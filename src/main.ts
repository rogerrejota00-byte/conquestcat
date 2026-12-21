import "./style.css";
import "./sim-ui.css";
import "./public-ui.css";
import { playFusion, borderOrigin, resetFusion, syncEmblems, setEmblemFocus, type FusionCtx, type FusionJob } from "../fusion";
import { sfx } from "./sound";
import { getAttackableNeighbors, libreFollowIds } from "./libre";
import { createLibreMode, loadLibreSave, type LibreRuntime } from "./libreMode";
import { badgeUrl } from "./emblem";
import { ESCUDOS_MUNI, ESCUDOS_COMARCA } from "./escudos-disponibles";
import { sfxX } from "./sound-extra";
import { cameraDelay, delayMs, pause } from "./timing";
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

type Muni = [name: string, comarca: string, pop: number, path: string, cx: number, cy: number, neighbors: number[], codi: string, icx: number, icy: number, ir: number];
interface Data { m: Muni[]; w: number; h: number }
interface Empire { m: Set<number>; pop: number }
interface Game {
  mode: "s" | "l"; key: string;
  S: Set<number>; ow: Record<number, number>; E: Map<number, Empire>; round: number; last: string; txt: string; over: number;
  lives?: number;
  playerId?: number | null;
  libreOver?: boolean;
}

/** Carga municipis.json; si falla o no responde, muestra un mensaje con botón de reintento en lugar de dejar la página en blanco. */
const LOAD_TIMEOUT_MS=15000;
function showLoadLoading():HTMLElement{
  const box=document.createElement("div");box.id="loaderr";box.setAttribute("role","status");box.setAttribute("aria-live","polite");
  box.innerHTML=`<div class="le-in"><h2>Carregant dades…</h2><p>Una mira i iniciarem la partida.</p></div>`;
  document.body.appendChild(box);return box}
function showLoadError():Promise<void>{
  return new Promise(res=>{
    const box=document.createElement("div");box.id="loaderr";box.setAttribute("role","alert");
    box.innerHTML=`<div class="le-in"><h2>No s'han pogut carregar les dades</h2><p>Comprova la connexió a Internet i torna-ho a provar.</p><button id="le-retry">🔄 Torna-ho a provar</button></div>`;
    document.body.appendChild(box);
    box.querySelector("button")!.addEventListener("click",()=>{box.remove();res()},{once:true})})}
async function loadData():Promise<Data>{
  const url=import.meta.env.BASE_URL+"municipis.json";
  for(;;){
    const loading=showLoadLoading();
    const ctl=new AbortController();
    const timer=setTimeout(()=>ctl.abort(),LOAD_TIMEOUT_MS);
    try{
      const r=await fetch(url,{signal:ctl.signal});
      if(!r.ok)throw new Error("HTTP "+r.status);
      const d=await r.json() as Data;
      clearTimeout(timer);loading.remove();return d;
    }catch(e){
      clearTimeout(timer);
      console.error("Error carregant municipis.json",e);
      loading.remove();
      await showLoadError();
    }
  }}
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
const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector(s) as T;
const ll=M.findIndex(m=>m[0]=="Llívia"),pg=M.findIndex(m=>m[0]=="Puigcerdà");
if(ll>=0&&pg>=0){M[ll][6].push(pg);M[pg][6].push(ll)}
const byC:Record<string,number[]>={};M.forEach((m,i)=>(byC[m[1]]=byC[m[1]]||[]).push(i));
const svg=$("#map") as unknown as SVGSVGElement,gg=$("#g") as unknown as SVGGElement;
gg.innerHTML=M.map((m,i)=>`<path data-i="${i}" d="${m[3]}"/>`).join("");
let P=[...gg.children] as SVGPathElement[];
interface Arc { a:number; b:number|null; d:string }
const arcKey=(ax:number,ay:number,bx:number,by:number)=>ax<bx||ax===bx&&ay<by?`${ax},${ay}|${bx},${by}`:`${bx},${by}|${ax},${ay}`;
const arcMap=new Map<string,{a:number;b:number|null;d:string}[]>();
M.forEach((m,i)=>{
 let x=0,y=0,startX=0,startY=0,prevX=0,prevY=0;
 const tokens=m[3].match(/[MLlz]|-?\d+(?:\.\d+)?/g)||[];
 const add=(x1:number,y1:number,x2:number,y2:number)=>{
  const key=arcKey(x1,y1,x2,y2),arcs=arcMap.get(key)||[];
  arcs.push({a:i,b:null,d:`M${x1} ${y1}L${x2} ${y2}`});arcMap.set(key,arcs);
 };
 for(let k=0;k<tokens.length;){
  const t=tokens[k++];
  if(t==="M"){x=+tokens[k++];y=+tokens[k++];startX=x;startY=y;prevX=x;prevY=y}
  else if(t==="l"){x+=+tokens[k++];y+=+tokens[k++];add(prevX,prevY,x,y);prevX=x;prevY=y}
  else if(t==="z"){if(prevX!==startX||prevY!==startY)add(prevX,prevY,startX,startY);prevX=startX;prevY=startY}
 }
});
let arcs:Arc[]=[];arcMap.forEach(items=>{
 if(items.length===1)arcs.push(items[0]);
 else if(items.length===2){items[0].b=items[1].a;arcs.push(items[0])}
});
const arcsM=arcs;
const borderGroup=document.createElementNS("http://www.w3.org/2000/svg","g");
borderGroup.setAttribute("pointer-events","none");
const highlightGroup=document.createElementNS("http://www.w3.org/2000/svg","g");
highlightGroup.setAttribute("pointer-events","none");
let vb={x:0,y:0,w:D.w,h:D.h};
// Mientras dura un gesto (arrastre, pinza, rueda) el tamaño/rect del SVG se lee una sola vez: leer clientWidth o
// getBoundingClientRect justo después de cambiar el viewBox obliga al navegador a recalcular el layout en CADA evento.
let gz:number[]|null=null,gr:DOMRect|null=null;
const sz=()=>gz??[svg.clientWidth,svg.clientHeight],sc=()=>{const[a,b]=sz();return Math.min(a/vb.w,b/vb.h)};
function setVB(){svg.setAttribute("viewBox",`${vb.x} ${vb.y} ${vb.w} ${vb.h}`);scheduleSync()}
function toW(sx:number,sy:number){const[a,b]=sz(),s=sc();return[vb.x+(sx-(a-vb.w*s)/2)/s,vb.y+(sy-(b-vb.h*s)/2)/s]}
/** Calcula el nuevo encuadre (sin tocar el DOM). Limita el zoom a [120, D.w*1.6] en vez de rechazarlo. Devuelve false si no cambia nada. */
function zoomState(f:number,sx:number,sy:number):boolean{const[wx,wy]=toW(sx,sy);const nw=Math.min(D.w*1.6,Math.max(120,vb.w/f));if(Math.abs(nw-vb.w)<1e-6)return false;const r=vb.h/vb.w;vb.w=nw;vb.h=nw*r;const[a,b]=sz(),s=sc();vb.x=wx-(sx-(a-vb.w*s)/2)/s;vb.y=wy-(sy-(b-vb.h*s)/2)/s;return true}
function zoom(f:number,sx:number,sy:number){if(zoomState(f,sx,sy))setVB()}
function fit(){const[a,b]=sz();vb.h=vb.w*b/a;setVB()}
/** Todo el mapa, centrado y con margen, sea cual sea la proporción del contenedor. */
let ext:{x:number;y:number;w:number;h:number}|null=null;
function extent(){if(!ext){let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;for(let i=0;i<N;i++){const r=bb(i);x0=Math.min(x0,r.x);y0=Math.min(y0,r.y);x1=Math.max(x1,r.x+r.width);y1=Math.max(y1,r.y+r.height)}ext={x:x0,y:y0,w:x1-x0,h:y1-y0}}return ext}
/** Zona de referencia del encuadre (el recuadro): del margen seguro superior al inicio del panel. El SVG ocupa todo el lienzo. */
function zone(){const b=sz()[1],top=TT.on?b*TT.top/100:(parseFloat(getComputedStyle($("#frame")).paddingTop)||0)+(document.body.classList.contains("playing")?8:0),bot=b*(TT.on?(TT.split - TT.pnY):50)/100,h=Math.max(60,bot-top);return{top,bot,h,cy:(top+bot)/2}}
function insets(){const z=zone();return{t:z.top,b:6}}
/** Mapa entero, de lado a lado del lienzo (2 % de aire), centrado en el hueco libre. */
const FULL_K=.911;   // factor de aire del mapa entero (menor = más grande)
/** Encuadre del mapa entero: el mismo en reposo y en cualquier zoom out de la simulación. */
function fullView(){const[a,b]=sz(),e=extent(),z=zone();
  const sw=TT.on?Math.max(.4,1-(TT.left+TT.right)/100):1;
  const w=Math.max(e.w/sw,e.h*a/Math.max(120,z.h-12))*FULL_K,s=a/w;
  return{x:e.x+e.w/2-w/2,y:e.y+e.h/2-z.cy/s,w,h:w*b/a}}
function fitAll(){const[a,b]=sz();if(!a||!b)return;Object.assign(vb,fullView());setVB()}
/** Si cambia el tamaño del mapa (giro, teclado, panel…) se conserva el centro y el ancho de vista. */
let lastIds:number[]=[];   // último encuadre pedido (combate o mapa entero): refit() lo reutiliza en vez de volver al mapa completo
let idleView=true;
if(typeof ResizeObserver!=="undefined")new ResizeObserver(()=>{const[a,b]=sz();if(!a||!b)return;
  if(idleView){fitAll();return}
  if(!document.body.classList.contains("tiktok")&&lastIds.length){frame(lastIds,120);return}   // público: el área del mapa cambia con las tarjetas/dock → se reencuadra con el tamaño nuevo
  const cx=vb.x+vb.w/2,cy=vb.y+vb.h/2;vb.h=vb.w*b/a;vb.x=cx-vb.w/2;vb.y=cy-vb.h/2;setVB()}).observe(svg);

/* ---------- Unitats del mapa: municipis (947) → comarques ---------- */
function syncContinue(){$("#bc").style.display=hasSave(localStorage,"cc_sim_state")?"inline-block":"none";$("#bcc").style.display=hasSave(localStorage,"cc_simc_state")?"inline-block":"none";$("#blc").style.display=hasSave(localStorage,LIBRE_KEY)?"inline-block":"none"}
/** Construeix (una sola vegada) el «mapa» de comarques amb el mateix format de tupla que els municipis:
    població = suma, veïns = comarques amb algun municipi veí, traçat = unió dels traçats, fronteres = arcs entre comarques diferents. */
function buildCom(){
 if(COM)return COM;
 const names=Object.keys(byC),idx=new Map(names.map((n,i)=>[n,i]));
 const cOf=(i:number)=>idx.get(MM[i][1])!;
 const nb=names.map(()=>new Set<number>());
 MM.forEach((m,i)=>m[6].forEach(j=>{if(j>=0&&j<MM.length){const a=cOf(i),b=cOf(j);if(a!==b){nb[a].add(b);nb[b].add(a)}}}));
 const slug=(t:string)=>t.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
 const CM:Muni[]=names.map((n,c)=>{const mem=byC[n];let pop=0,sx=0,sy=0;mem.forEach(i=>{pop+=MM[i][2];sx+=MM[i][4];sy+=MM[i][5]});
  const cx=sx/mem.length,cy=sy/mem.length;
  return [n,n,pop,mem.map(i=>MM[i][3]).join(""),cx,cy,[...nb[c]],slug(n),cx,cy,0] as Muni});
 const am=new Map<string,Arc>();
 arcsM.forEach(a=>{const ca=cOf(a.a),cb=a.b===null?null:cOf(a.b);if(cb!==null&&ca===cb)return;
  const k=cb===null?ca+"|n":Math.min(ca,cb)+"|"+Math.max(ca,cb),e=am.get(k);
  if(e)e.d+=a.d;else am.set(k,{a:ca,b:cb,d:a.d})});
 const carcs=[...am.values()];
 /* Traçat de cada comarca = només el contorn exterior (anells encadenats des dels arcs), amb el mateix format «M x y l dx dy … z» que els municipis.
    Així cap traç (conquesta doble, selecció) ensenya les fronteres municipals de dins. */
 CM.forEach((m,c)=>{
  const sg:number[][]=[];
  carcs.forEach(a=>{if(a.a===c||a.b===c){const v=(a.d.match(/-?\d+(?:\.\d+)?/g)||[]).map(Number);for(let k=0;k+3<v.length;k+=4)sg.push([v[k],v[k+1],v[k+2],v[k+3]])}});
  const key=(x:number,y:number)=>x.toFixed(3)+","+y.toFixed(3),ends=new Map<string,number[]>();
  sg.forEach((q,k)=>{for(const e of [key(q[0],q[1]),key(q[2],q[3])]){const l=ends.get(e);if(l)l.push(k);else ends.set(e,[k])}});
  const used=new Array(sg.length).fill(false);let d="";
  for(let k0=0;k0<sg.length;k0++){
   if(used[k0])continue;used[k0]=true;
   let [x0,y0,x1,y1]=sg[k0];d+=`M${x0} ${y0}`;let px=x0,py=y0,cx=x1,cy=y1;d+=`l${cx-px} ${cy-py}`;px=cx;py=cy;
   for(;;){
    if(key(px,py)===key(x0,y0))break;
    const nx=(ends.get(key(px,py))||[]).find(j=>!used[j]);if(nx===undefined)break;
    used[nx]=true;const q=sg[nx],fw=key(q[0],q[1])===key(px,py),tx=fw?q[2]:q[0],ty=fw?q[3]:q[1];
    d+=`l${tx-px} ${ty-py}`;px=tx;py=ty}
   d+="z"}
  if(d)m[3]=d});
 return COM={M:CM,arcs:carcs,geo:false}}
/** Centre i radi del cercle inscrit de cada comarca (per al lloc de l'escut): graella + distància a la frontera exterior. Cal que els traçats siguin al DOM. */
function calcInscribed(C:{M:Muni[];arcs:Arc[]}){
 const pt=svg.createSVGPoint();
 C.M.forEach((m,c)=>{
  const sg:number[]=[];
  C.arcs.forEach(a=>{if(a.a===c||a.b===c)(a.d.match(/-?\d+(?:\.\d+)?/g)||[]).forEach(v=>sg.push(+v))});
  if(!sg.length)return;
  const r=P[c].getBBox(),st=Math.max(r.width,r.height)/22;
  const dist=(x:number,y:number)=>{let best=1e18;
   for(let k=0;k+3<sg.length;k+=4){const x1=sg[k],y1=sg[k+1],dx=sg[k+2]-x1,dy=sg[k+3]-y1,l=dx*dx+dy*dy;
    let t=l?((x-x1)*dx+(y-y1)*dy)/l:0;t=t<0?0:t>1?1:t;const ex=x1+t*dx-x,ey=y1+t*dy-y,d=ex*ex+ey*ey;if(d<best)best=d}
   return Math.sqrt(best)};
  let bx=m[4],by=m[5],br=-1;
  const scan=(x0:number,y0:number,x1:number,y1:number,s:number)=>{for(let y=y0;y<=y1;y+=s)for(let x=x0;x<=x1;x+=s){
   pt.x=x;pt.y=y;if(!P[c].isPointInFill(pt))continue;const d=dist(x,y);if(d>br){br=d;bx=x;by=y}}};
  scan(r.x,r.y,r.x+r.width,r.y+r.height,st);
  if(br>0){const cx=bx,cy=by;scan(cx-st,cy-st,cx+st,cy+st,st/6)}
  m[8]=bx;m[9]=by;m[10]=Math.max(br,0)})}
/** Canvia el mapa entre municipis i comarques (repinta els traçats, fronteres i context de fusió). */
function useUnits(k:UMode){
 if(k===UM)return;
 fusion?.cancel();resetFusion();
 BF=BF0();setEmblemFocus(null);clearHighlightCache();highlightGroup.innerHTML="";clearContact();borderGroup.innerHTML="";
 UM=k;
 let C:{M:Muni[];arcs:Arc[]}|null=null;
 if(k=="c"){C=buildCom();M=C.M;arcs=C.arcs}else{M=MM;arcs=arcsM}
 N=M.length;bbc.length=0;ext=null;
 gg.innerHTML=M.map((m,i)=>`<path data-i="${i}" d="${m[3]}"${k=="c"?' fill-rule="evenodd"':""}/>`).join("");
 P=[...gg.children] as SVGPathElement[];
 ctx=mkCtx();
 byName.clear();byCodi.clear();M.forEach((m,i)=>{byName.set(m[0].trim().toLowerCase(),i);byCodi.set(String(m[7]),i)});
 if(k=="c"&&COM&&!COM.geo){calcInscribed(COM);COM.geo=true}}
/** Pantallas: menú (mapa entero de fondo) / partida (HUD) / simulación (panel de altura fija + controles). */
function showMenu(){setNext(false);closeRank();idleView=true;useUnits("m");syncContinue();   // «Continuar» aparece en cuanto hay partida guardada
 document.body.classList.remove("playing","sim");$("#menu").style.display="block";fitAll()}
function hideMenu(sim:boolean){idleView=false;lastIds=[];document.body.classList.add("playing");document.body.classList.toggle("sim",sim);$("#menu").style.display="none"}
/* ---------- Ajustes TikTok: márgenes de seguridad, tamaño y posición del panel ---------- */
interface TTCfg{on:boolean;top:number;bottom:number;left:number;right:number;scale:number;pos:"bottom"|"top";hud:boolean;nav:boolean;guide:boolean;seen:boolean;split:number;hudY:number;cardsY:number;pnX:number;pnY:number;kEmb:number;kName:number;kChip:number;kDie:number;kSum:number;kGap:number}
const TT_PRESETS:Record<string,Partial<TTCfg>>={
 std:{top:9,bottom:12,left:3,right:14,scale:100,pos:"bottom"},      // mapa 50 % arriba · panel 50 % abajo · 12 % libre para cuenta y descripción · botones 14 % dcha.
 big:{top:8,bottom:11,left:2,right:13,scale:92,pos:"bottom"}};       // tarjetas algo más pequeñas
const TT_DEF:TTCfg={on:false,top:7,bottom:12,left:4,right:15,scale:100,pos:"bottom",hud:true,nav:true,guide:false,seen:false,split:50,hudY:3,cardsY:-5,pnX:0,pnY:0,kEmb:130,kName:120,kChip:115,kDie:95,kSum:100,kGap:100};
/** Herramientas de desarrollo (TikTok, episodio inicial…): solo con `vite dev` o VITE_DEV_TOOLS=true. En el build público quedan desactivadas. */
const DEV_TOOLS:boolean=import.meta.env.DEV||import.meta.env.VITE_DEV_TOOLS==="true";
if(!DEV_TOOLS)document.querySelectorAll<HTMLElement>("[data-dev]").forEach(e=>e.style.display="none");
let TT:TTCfg={...TT_DEF};
if(DEV_TOOLS){
try{const r=localStorage.getItem("cc_tt");if(r)TT={...TT_DEF,...JSON.parse(r)}}catch(e){}
TT.on=true}   // dev mode = layout TikTok (sin dock público)
const ttEl=$("#ttcfg");
let booted=false;
/** Reencuadra el mapa tras cambiar márgenes o tamaños. */
function refit(){if(idleView)fitAll();else if(G&&G.mode==="l"&&G.playerId!=null){frame(libreFollowIds(G, i=>M[i][6]),250);return}else if(lastIds.length)frame(lastIds,250);else if(G&&G.mode==="s"&&G.S.size)frame([...G.S],250)}
function applyTT(){
 TT.pos="bottom";   // layout 50/50: el panel siempre va abajo (ya no existe «panel arriba»)
 const b=document.body,st=b.style;
 b.classList.toggle("tiktok",TT.on);
 b.classList.toggle("tt-nohud",TT.on&&!TT.hud);b.classList.toggle("tt-nonav",TT.on&&!TT.nav);b.classList.toggle("tt-guide",TT.on&&TT.guide);
 (["top","bottom","left","right"] as const).forEach(k=>st.setProperty("--tt-"+k,String(TT.on?TT[k]:0)));st.setProperty("--tt-scale",String(TT.on?TT.scale/100:1));   // fuera del modo TikTok no hay márgenes de seguridad
 {const on=TT.on,k=(v:number)=>String(on?v/100:1);   // ajustes de posición/tamaño de componentes (solo en modo TikTok)
  st.setProperty("--split",(on?TT.split:50)+"%");st.setProperty("--hud-y",(on?TT.hudY:0)+"%");st.setProperty("--cards-y",(on?TT.cardsY:0)+"%");st.setProperty("--pn-x",(on?TT.pnX:0)+"%");st.setProperty("--pn-y",(on?TT.pnY:0)+"%");
  st.setProperty("--k-emb",k(TT.kEmb));st.setProperty("--k-name",k(TT.kName));st.setProperty("--k-chip",k(TT.kChip));
  st.setProperty("--k-die",k(TT.kDie));st.setProperty("--k-sum",k(TT.kSum));st.setProperty("--k-gap",k(TT.kGap))}
 ttEl.querySelectorAll<HTMLInputElement|HTMLSelectElement>("[data-k]").forEach(el=>{const k=el.dataset.k as keyof TTCfg;
  if(el instanceof HTMLInputElement&&el.type==="checkbox")el.checked=Boolean(TT[k]);else el.value=String(TT[k]);
  const o=el.parentElement?.querySelector("output");if(o)o.textContent=TT[k]+"%"});
 if(booted)refit();
 if(DEV_TOOLS)try{localStorage.setItem("cc_tt",JSON.stringify(TT))}catch(e){}}
let ttPrev=false;
const demoCards=()=>{const c=(k:string,r:string,n:string,v:number[],w:string)=>`<div class="vs-card ${k} locked${w}"><div class="vs-role">${r}</div><div class="vs-name"><div class="reel locked"><b style="font-size:${nameFs(n)}">${n}</b></div></div><div class="vs-chips">1.560 hab. · 1 mun.</div><div class="vs-dice">${v.map(x=>`<span class="die">${dieFace(x)}</span>`).join("")}</div><div class="vs-sum"><span class="f">${v.join("+")} x 1.0</span><span class="r">${v.reduce((a,b)=>a+b,0)}.0</span></div></div>`;
  return `<div class="versus"><div class="vs-side atk">${c("atk","","Vilamòs",[4,2,6],"")}</div><img class="vs-mid" src="/icons/vs_icon.png" alt="VS"><div class="vs-side def">${c("def","","Sant Pau de Segúries",[5,6,3]," win")}</div></div><button class="g" disabled>⏭ Següent batalla</button>`};
/** Abre/cierra el panel. Si no hay partida, enseña una vista previa con datos de ejemplo para ajustar con el mapa real detrás. */
function ttOpen(open:boolean){
 if(open){if(!document.body.classList.contains("playing")){ttPrev=true;document.body.classList.add("playing","sim","tt-prev");
   $("#h1").innerHTML="<b>947</b> imperis";$("#h2").innerHTML="Episodi <b>1</b> · Batalla <b>1</b>";msg(demoCards());renderCtl();fitAll()}
  ttEl.hidden=false}
 else{ttEl.hidden=true;if(ttPrev){ttPrev=false;document.body.classList.remove("tt-prev");hideSimNav();msg("");showMenu()}}}
ttEl.addEventListener("input",e=>{const el=e.target as HTMLInputElement|HTMLSelectElement;
 if(el.id==="tt-pre"){if(el.value&&TT_PRESETS[el.value]){Object.assign(TT,TT_PRESETS[el.value]);applyTT()}return}
 const k=el.dataset.k as keyof TTCfg|undefined;if(!k)return;
 (TT as any)[k]=el instanceof HTMLInputElement&&el.type==="checkbox"?el.checked:el instanceof HTMLInputElement&&el.type==="range"?+el.value:el.value;
 if(k==="on"&&TT.on&&!TT.seen){TT.seen=true;TT.guide=true}   // primera vez: se enseña la guía para ver las zonas de TikTok
 $<HTMLSelectElement>("#tt-pre").value="";applyTT()});
$("#tt-x").onclick=$("#tt-ok").onclick=()=>ttOpen(false);
$("#tt-reset").onclick=()=>{TT={...TT_DEF,on:TT.on};applyTT()};
$("#btt").onclick=()=>ttOpen(true);
applyTT();

const reducedMotion=()=>typeof matchMedia!=="undefined"&&matchMedia("(prefers-reduced-motion: reduce)").matches;

const bbc:(DOMRect|undefined)[]=[];
const bb=(i:number)=>(bbc[i]??=P[i].getBBox());
let camRaf=0;
let frameCancel:(()=>void)|null=null;
function stopCam(){cancelAnimationFrame(camRaf);camRaf=0;frameCancel?.();frameCancel=null}
/** Espera a que la cámara esté quieta, aunque un reencuadre (refit) haya sustituido la animación original. */
const camIdle=()=>new Promise<void>(r=>{const w=()=>{if(camRaf)requestAnimationFrame(w);else r()};w()});
function frame(ids:number[],ms=850):Promise<void>{
  lastIds=ids;
  let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;
  for(const i of ids){const r=bb(i);x0=Math.min(x0,r.x);y0=Math.min(y0,r.y);x1=Math.max(x1,r.x+r.width);y1=Math.max(y1,r.y+r.height)}
  const px=(x1-x0)*.1+15,py=(y1-y0)*.1+15;x0-=px;x1+=px;y0-=py;y1+=py;
  const[a,b]=sz(),z=zone(),be=Math.max(60,z.h-12),w=Math.max(x1-x0,(y1-y0)*a/be,150),h=w*b/a,s=a/w,f={...vb},t=ids.length===N?fullView():{x:(x0+x1)/2-w/2,y:(y0+y1)/2-z.cy/s,w,h},d=cameraDelay(ms,SIM.speed,reducedMotion());
  let resolveDone:()=>void=()=>{};
  const done=new Promise<void>(r=>resolveDone=r);
  stopCam();
  frameCancel=()=>{resolveDone();frameCancel=null};
  if(t.w<f.w*0.88)sfx.zoomIn();
   if(G&&(G.mode=="s"||G.mode=="l")){const focusIds=(BF.atk!==null||BF.def!==null||BF.cands.size>0)?(()=>{const s=new Set<number>();if(BF.atk!==null)s.add(BF.atk);if(BF.def!==null)s.add(BF.def);BF.cands.forEach(x=>s.add(x));return s})():undefined;syncEmblems(ctx,t,{scale:Math.min(a/t.w,b/t.h),focusIds});}   // una sola sincronización con la vista DESTINO: solo los escudos del atacante y posibles defensores se cargan durante el zoom de batalla
  const fcx=f.x+f.w/2,fcy=f.y+f.h/2,tcx=t.x+t.w/2,tcy=t.y+t.h/2;
  let t0=0;   // el reloj arranca en el primer fotograma: el trabajo previo (escudos, pintado, guardado) no se "come" la animación
  const run=(n:number)=>{t0||=n;const k=d<=0?1:Math.min(1,(n-t0)/d),e=k<.5?4*k*k*k:1-Math.pow(-2*k+2,3)/2;
   const cw=f.w*Math.pow(t.w/f.w,e),ch=cw*b/a,cx=fcx+(tcx-fcx)*e,cy=fcy+(tcy-fcy)*e;
   vb.w=cw;vb.h=ch;vb.x=cx-cw/2;vb.y=cy-ch/2;setVB();if(k<1)camRaf=requestAnimationFrame(run);else{camRaf=0;flushSync();resolveDone();frameCancel=null}};
  camRaf=requestAnimationFrame(run);
  return done}
const ptr=new Map<number,[number,number]>();let moved=0,pd=0,pcx=0,pcy=0;
const gBegin=()=>{if(!gz){gz=[svg.clientWidth,svg.clientHeight];gr=svg.getBoundingClientRect()}};
const gEnd=()=>{if(ptr.size===0&&!wheelRaf){gz=null;gr=null;flushSync()}};
/** Como mucho UN cambio de viewBox por frame, aunque lleguen varios pointermove. */
let vbQ=0;const queueVB=()=>{if(!vbQ)vbQ=requestAnimationFrame(()=>{vbQ=0;setVB()})};
const dist=()=>{const[p,q]=[...ptr.values()];return Math.hypot(p[0]-q[0],p[1]-q[1])};
const ctr=():[number,number]=>{const[p,q]=[...ptr.values()],r=gr??svg.getBoundingClientRect();return[(p[0]+q[0])/2-r.left,(p[1]+q[1])/2-r.top]};
svg.addEventListener("pointerdown",e=>{stopCam();gBegin();ptr.set(e.pointerId,[e.clientX,e.clientY]);moved=0;if(ptr.size==2){pd=dist();[pcx,pcy]=ctr()}});
svg.addEventListener("pointermove",e=>{if(!ptr.has(e.pointerId))return;const o=ptr.get(e.pointerId)!;
 if(ptr.size==1){const dx=e.clientX-o[0],dy=e.clientY-o[1];moved+=Math.abs(dx)+Math.abs(dy);const s=sc();vb.x-=dx/s;vb.y-=dy/s;queueVB()}
 ptr.set(e.pointerId,[e.clientX,e.clientY]);
 if(ptr.size==2){moved=99;pinchQ||=requestAnimationFrame(pinchStep)}});
/* pinza: una vez por frame, con los DOS dedos ya actualizados. Zoom alrededor del centro anterior + desplazamiento del centro. */
let pinchQ=0;
const pinchStep=()=>{pinchQ=0;if(ptr.size!==2)return;const d=dist(),[cx,cy]=ctr();
  if(pd){zoomState(d/pd,pcx,pcy);const s=sc();vb.x-=(cx-pcx)/s;vb.y-=(cy-pcy)/s;setVB()}
  pd=d;pcx=cx;pcy=cy};
const up=(e:PointerEvent)=>{const wasTap=moved===0&&G?.mode==="l";ptr.delete(e.pointerId);pd=0;gEnd();if(libreGuard())return;if(wasTap){const t=e.target as SVGElement|null;const di=t?.getAttribute("data-i");if(di!=null){const mi=+di;const ow=G.ow[mi];const cands=getAttackableNeighbors(G, i=>M[i][6], G.playerId);libreDef=ow!==undefined&&ow!==null&&cands.includes(ow)?ow:null;renderLibreTargets();}}};
svg.addEventListener("pointerup",up);svg.addEventListener("pointercancel",e=>{ptr.delete(e.pointerId);pd=0;gEnd()});
/* Rueda / trackpad: el zoom es proporcional al desplazamiento (exponencial) y se aplica suavizado frame a frame hacia el objetivo,
   en lugar de saltar ×1,25 de golpe por cada evento. */
let zRem=1,zAx=0,zAy=0,wheelRaf=0,zLast=0;
const wheelStep=(now:number)=>{
 const dt=Math.min(50,Math.max(1,now-zLast));zLast=now;
 const f=Math.pow(zRem,1-Math.exp(-dt/80));   // ~80 ms de suavizado
 if(zoomState(f,zAx,zAy))zRem/=f;else zRem=1;
 setVB();
 if(Math.abs(Math.log(zRem))>.002)wheelRaf=requestAnimationFrame(wheelStep);else{wheelRaf=0;zRem=1;gEnd()}};
svg.addEventListener("wheel",e=>{e.preventDefault();stopCam();gBegin();
 const dy=Math.max(-300,Math.min(300,e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?100:1)));
 zRem=Math.max(.05,Math.min(20,zRem*Math.exp(-dy*(e.ctrlKey?.012:.0022))));
 zAx=e.clientX-gr!.left;zAy=e.clientY-gr!.top;
 if(!wheelRaf){zLast=performance.now()-16;wheelRaf=requestAnimationFrame(wheelStep)}},{passive:false});
const hs=(s:string)=>{let h=2166136261;for(const c of s){h^=c.charCodeAt(0);h=Math.imul(h,16777619)}return h>>>0};
const rng=(a:number)=>()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const fmt=(n:number)=>n.toLocaleString("ca-ES");
let pnT=0;
let rerollSide:{atk:boolean;def:boolean}={atk:false,def:false};
/** Actualiza el panel en sitio: reutiliza los nodos existentes (misma identidad y listeners) y solo sustituye los que cambian de etiqueta o desaparecen. */
const morph=(dst:Element,src:Element)=>{
  const ds=dst.childNodes,ss=src.childNodes,n=Math.max(ds.length,ss.length);
  for(let i=0;i<n;i++){
    const d=ds[i],s=ss[i];
    if(!s){if(d)d.remove();continue}
    if(!d){dst.appendChild(s.cloneNode(true));continue}
    if(d.nodeType!==s.nodeType||(d.nodeType===1&&(d as Element).tagName!==(s as Element).tagName)){dst.replaceChild(s.cloneNode(true),d);continue}
    if(d.nodeType===3){d.nodeValue=s.nodeValue;continue}
    if(d.nodeType===1){
      const de=d as Element,se=s as Element;
      for(const a of Array.from(de.attributes))if(!se.hasAttribute(a.name))de.removeAttribute(a.name);
      for(const a of Array.from(se.attributes))if(de.getAttribute(a.name)!==a.value)de.setAttribute(a.name,a.value);
      morph(de,se);
    }
  }
};
/** Panel con entrada/salida suaves (misma duración y curva que la barra): solo anima al pasar de vacío a lleno o al revés, no en cada tirada. */
const msg=(h:string,noAnim=false)=>{const pn=$("#pn"),had=pn.childElementCount>0;
  if(!h){if(!had||pn.classList.contains("leave"))return;if(reducedMotion()){pn.innerHTML="";return}pn.classList.add("leave");pnT=window.setTimeout(()=>{pn.classList.remove("leave");pn.innerHTML=""},280);return}
  clearTimeout(pnT);const wasLeaving=pn.classList.contains("leave");pn.classList.remove("leave");
  if(had&&!wasLeaving){const next=document.createElement("div");next.innerHTML=h;morph(pn,next)}else pn.innerHTML=h;
  if(noAnim)pn.querySelectorAll<HTMLElement>(".vs-card,.vs-card .vs-emb").forEach(el=>{el.style.animation="none"});
  if(!had||wasLeaving){pn.classList.remove("enter");void pn.offsetWidth;pn.classList.add("enter")}};
let G!:Game;
const newGame=(mode:Game["mode"],o:Partial<Game>={}):Game=>({mode,key:"",txt:"",S:new Set(),ow:{},E:new Map(),round:0,last:"",over:0,...o});
const libreRuntime:LibreRuntime={
  getUniverse:()=>({S:new Set(M.map((_,i)=>i)),popOf:i=>M[i][2]}),
  load:()=>loadLibreSave(localStorage,LIBRE_KEY,M.length),
  setSession(session,options){
    G={mode:"l",key:"",txt:"",S:session.S,ow:session.ow,E:session.E,round:session.round,last:"",over:0,lives:session.lives,playerId:session.playerId,libreOver:options.terminal?true:false};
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
const SIM={tok:0,speed:1,auto:false};   // velocidad predeterminada ×1
sfx.speed=()=>SIM.speed;
/* El botón «Siguiente batalla» vive en #ctl, fuera del lienzo */
let waitNext=false;
function setNext(on:boolean){waitNext=on;const b=document.getElementById("nx");if(b)b.hidden=!on}
let simSeed=0,simEp="",simRng:()=>number=Math.random;
let fusion: ReturnType<typeof playFusion> | null = null;
let doblePos = -1;     // posición 0, 1 o 2 dentro del grupo de 3 batallas
let dobleConquista = false; // true si la batalla actual debe activar conquista doble
let lastWasDouble=false;
let dobleResultado: 'cara' | 'cruz' | null = null; // resultado de la moneda de la batalla en curso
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
const PAL=["#e4572e","#f3a712","#8fc54a","#2e9e6b","#1fb5ad","#3a86ff","#5e60ce","#9b5de5","#d65db1","#ff7a9a","#a1785f","#4cc9f0","#b5179e","#6a994e","#f4845f","#8b9bb4"];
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

/** Mezcla el color del imperio con el fondo oscuro (~28 % color, 72 % fondo). */
function dimHex(h: string): string {
 const n = parseInt(h.slice(1), 16),
       r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255,
       s = 0.03, k = 0.27;   // incluye el atenuado que antes añadía un filtro CSS por municipio
 const c = [
  (0.213 + 0.787 * s) * r + (0.715 - 0.715 * s) * g + (0.072 - 0.072 * s) * b,
  (0.213 - 0.213 * s) * r + (0.715 + 0.285 * s) * g + (0.072 - 0.072 * s) * b,
  (0.213 - 0.213 * s) * r + (0.715 - 0.715 * s) * g + (0.072 + 0.928 * s) * b
 ].map(v => Math.max(0, Math.min(255, Math.round(v * k))));
 return "#" + c.map(v => v.toString(16).padStart(2, "0")).join("");
}

/** Solo toca fill y stroke (color); nunca strokeWidth ni nada de las fronteras. */
function tint(p: SVGElement, c: string) {
 p.style.fill = c;
 p.style.stroke = c;
}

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
const qa=(t:string)=>t.replace(/&/g,"&amp;").replace(/"/g,"&quot;").replace(/</g,"&lt;");
const mkCtx=():FusionCtx=>({ defs, fx, emb, M, P, bb, scale: sc, members: (id:number)=>G.E.get(id)!.m, empires: ()=>G.E.keys(), color: col, emblem: (id:number)=>emblemUrl(id), badge: (id:number)=>badgeUrl(M[id][0]), paint, speed: ()=> SIM.speed });
ctx = mkCtx();
// escudos: sincronizar con lo que se ve (cámara) sin más de un barrido por frame
let syncQ=0;
const view=()=>{const[a,b]=sz(),[x0,y0]=toW(0,0),[x1,y1]=toW(a,b);return{x:x0,y:y0,w:x1-x0,h:y1-y0}};
let syncT=0,syncLast=0;
/** Barrido de escudos: como mucho uno cada 120 ms y NUNCA mientras la cámara se mueve (animación `camRaf`, gesto `gz` o rueda `wheelRaf`).
 *  Si llega una petición durante el movimiento queda pendiente y se hace UNA sincronización final con la vista real (flushSync). */
const camBusy=()=>!!camRaf||!!wheelRaf||!!gz;
let syncPend=false;
function scheduleSync(){if(!G)return;
 if(camBusy()){syncPend=true;return}
 if(syncQ||syncT)return;
 syncT=window.setTimeout(()=>{syncT=0;syncQ=requestAnimationFrame(()=>{syncQ=0;
   if(!G)return;
  if(camBusy()){syncPend=true;return}
  syncLast=performance.now();syncEmblems(ctx,view())})},Math.max(0,syncLast+120-performance.now()))}
function flushSync(){if(syncPend){syncPend=false;scheduleSync()}}
function paint(i:number){const id=G.ow[i],c=col(id),sz=G.E.get(id)!.m.size;P[i].style.fill=c;P[i].style.stroke=c;P[i].style.strokeWidth=sz>1?"1":".6"}
function refreshFront(){fixColors();refreshBorders()}
const T=(f:()=>void,ms:number)=>{const k=SIM.tok;setTimeout(()=>{if(k==SIM.tok)f()},delayMs(ms,SIM.speed))};
function renderCtl(){
 const speeds=DEV_TOOLS?[1,3,10,30,100]:[1,3,10];   // en público solo ×1 ×3 ×10
 simnav.innerHTML=`<div class="seg" role="group" aria-label="Velocitat">${speeds.map(s=>`<button class="${SIM.speed==s?"":"g"}" data-s="${s}">×${s}</button>`).join("")}</div>`+
  `<div class="ico">${DEV_TOOLS?`<button class="g" id="rd-draw" disabled title="Repeteix sorteig" aria-label="Repeteix sorteig">🎲</button><button class="g" id="rd-bat" disabled title="Repeteix batalla" aria-label="Repeteix batalla">⚔️</button>`:""}<button class="g" id="snd" title="So" aria-label="So">${sfx.muted()?"🔇":"🔊"}</button><button class="g" id="exp" title="Desa la partida" aria-label="Desa la partida">💾</button>${DEV_TOOLS?`<button class="g" id="ttb" title="Ajustos TikTok" aria-label="Ajustos TikTok">📱</button>`:""}<button class="g" id="sx" title="Tanca" aria-label="Tanca">✕</button></div>`;
 simnav.classList.add("on");setRedo()}
function hideSimNav(){simnav.classList.remove("on")}
const dieImgs = preloadDieFaces();   // precarga: sin parpadeo al girar
const epStart=()=>Math.max(1,parseInt(simEp)||1);   // número d'episodi inicial (camp opcional del menú)
const epNow=()=>epStart()+Math.floor(G.round/3);   // 3 batalles per episodi
function setHud(){if(G.mode==="l"){const pid=G.playerId;$("#h1").innerHTML=`<b>${G.lives??5}</b> ❤️`;$("#h2").innerHTML=pid!==null&&pid!==undefined?`${lab(pid)} · ${(M[pid]?.[2]??0).toLocaleString("ca-ES")} hab.`:"Modo Libre";return}$("#h1").innerHTML="<b>"+G.E.size+"</b> imperis";const done=((G.round%3)+1);const chips=[0,1,2].map(i=>`<i class="hd-chip${i<done?' on':''}"></i>`).join("");$("#h2").innerHTML=`⚔️ <span class="hd-chips">${chips}</span>`}
const nm=(t:string)=>t.length>20?t.slice(0,19)+"…":t;   // máx. 20 caracteres (espacios y «…» incluidos)
const nameFs=(t:string)=>t.length>30?".84em":t.length>22?".92em":"";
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
let barPrev:[number,number]=[1,1];   // totales de la barra en el render anterior (la animación parte de ahí)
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
   `<div class="vs-chips">${e?`${fmt(e.pop)} hab. · ${e.m.size} ${UL().ab}`:""}</div>`+
   `<div class="vs-dice">${dice}</div>`+`<div class="vs-sum"${settled.length&&e?"":' style="visibility:hidden"'}><span class="f">${settled.filter(Boolean).join("+")||0} x ${m.toFixed(1)}</span><span class="r">${(sum*m).toFixed(1)}</span></div>`+`</div>`};
 const tot=(id:number|null,r:number[])=>{
  if(id===null||!G.E.get(id))return 0;
  const settled=settledCount===undefined?r:r.slice(0,settledCount);
  return settled.reduce((u,v)=>u+v,0)*empMult(G.E.get(id)!);
 };
 const ta=tot(a,ra),tb=tot(d,rb),any=ta>0||tb>0,fa=any?Math.max(ta,.5):1,fd=any?Math.max(tb,.5):1,pa=any?barPrev[0]:fa,pd=any?barPrev[1]:fd;
 barPrev=any?[fa,fd]:[1,1];   // sin tiradas = barra neutra y reinicio para la siguiente batalla
 const bar=`<div class="vs-bar${any?"":" idle"}${res?" res-"+res:""}${pa===fa&&pd===fd?" still":""}"><i class="a" style="flex-grow:${fa};--f:${pa}"></i><i class="d" style="flex-grow:${fd};--f:${pd}"></i></div>`;
  return `<div class="versus"><div class="vs-side atk">${card(a,ra,"atk","",res==="a")}</div><img class="vs-mid" src="/icons/vs_icon.png" alt="VS"><div class="vs-side def">${card(d,rb,"def","",res==="d")}</div>${bar}</div>`};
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

/** Como frame() pero retorna una promesa que se resuelve cuando termina la animación de la cámara. */
function frameAsync(ids: number[], ms = 650): Promise<void> {
  return frame(ids, ms);
}

/**
 * Muestra el popup de conquista doble, lanza la moneda y espera a que termine la animación.
 * El popup se oculta antes de retornar.
 * Retorna la info de la conquista doble si salió cara y se pudo conquistar, o null en caso contrario.
 */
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
const escH = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
function clearCand() { P.forEach(p => p.classList.remove('cand', 'cand-hot', 'cand-final')); }

/* ---------- Conquesta d'imperi: SIEMPRE se conquista el imperio entero (batalla normal, doble y massacre) ---------- */
/** Traspasa TODO el imperio `lo` al ganador `w` (estado + datos para la animación de fusión). No pinta. */
function absorb(w: number, lo: number): FusionJob {
  const W = G.E.get(w)!, Lo = G.E.get(lo)!;
  let contact = -1, loserMuni = -1;
  outer: for (const i of Lo.m) { for (const n of M[i][6]) { if (G.ow[n] === w) { contact = n; loserMuni = i; break outer; } } }
  const origin: [number, number] = contact < 0 ? [M[lo][4], M[lo][5]] : borderOrigin(M, loserMuni, contact);
  let border = '';
  for (const arc of arcs) { const oa = owner(arc.a), ob = arc.b === null ? null : owner(arc.b); if ((oa === w && ob === lo) || (oa === lo && ob === w)) border += arc.d; }
  const mv = [...Lo.m], old = [...W.m];
  mv.forEach(i => { G.ow[i] = w; W.m.add(i); }); W.pop += Lo.pop; G.E.delete(lo);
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
const isMassacre = (sa: number, sb: number) => Math.max(sa, sb) > 2 * Math.min(sa, sb);
/** Imperio vecino más débil: menos municipios y, a igualdad, menos población. */
function weakestNeighbour(w: number): number | null {
  let best: number | null = null;
  for (const n of neighEmpires(w)) {
    const e = G.E.get(n); if (!e) continue;
    const b = best === null ? null : G.E.get(best)!;
    if (!b || e.m.size < b.m.size || (e.m.size === b.m.size && e.pop < b.pop)) best = n;
  }
  return best;
}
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
  await frameAsync([...G.E.get(w)!.m, ...G.E.get(t)!.m], 750);
  if (tok !== SIM.tok) { hideMassacre(); return; }
  flashLine(contactD(w, t), '#e8323c', true); shake();
  await runFusion(w, t).done;
  if (tok !== SIM.tok) { hideMassacre(); return; }
  if (reducedMotion()) await pause(1200,SIM.speed,true,1200);
  if (tok !== SIM.tok) { hideMassacre(); return; }
  pulseBorder(w);
  hideMassacre();
  clearBattleFocus(); smartFrameAfter(w); scheduleSync(); refreshFront(); saveSimState();
}

/* ---------- Conquesta doble ---------- */
/** Imperios vecinos del ganador: la conquista doble puede arrebatar uno ENTERO. */
function dobleCandidates(winner: number): number[] { return [...neighEmpires(winner)]; }
function neighborMunis(id: number): number[] {
  const e = G.E.get(id);
  if (!e) return [];
  const l: number[] = [];
  e.m.forEach(i => M[i][6].forEach(j => {
   if (G.S.has(j) && G.ow[j] !== id) l.push(j);
  }));
  return l;
}
/**
 * Moneda + sorteo del imperio vecino. NO hace la conquista ni cierra el popup si salió cara:
 * el popup se mantiene hasta que acaba la fusión (lo cierra runDoble). Devuelve el imperio elegido o null.
 * Orden del RNG: moneda → objetivo.
 */
async function showDoblePopup(winner: number, pack = false): Promise<number | "cruz" | null> {
  const tok = SIM.tok;
const cands = dobleCandidates(winner);
  if (cands.length === 0) return null;
const mine = [...G.E.get(winner)!.m];
  const candMunis = cands.flatMap(c => [...G.E.get(c)!.m]);
  const border = candMunis.filter(i => M[i][6].some(j => G.ow[j] === winner));
  const defMunis = [...new Set(neighborMunis(winner))];

const reduced = reducedMotion();
msg('');
clearTimeout(pnT);
setBattleFocus(pack ? { atk: winner, munis: defMunis, outline: true } : { atk: winner, cands, outline: true });
const winnerEmbReady = reduced ? Promise.resolve(embUrl(winner)) : loadEmb(winner);
if (!pack && !reduced) await new Promise(res => setTimeout(res, 280));
if (tok !== SIM.tok) { clearCand(); return null; }
const pn = $("#pn");
pn.classList.remove("leave", "enter");
pn.innerHTML = "";
const popup = ensureDoblePopup();
const coin = document.getElementById('doble-coin')!;
const tgt = document.getElementById('doble-target')!;
const im = document.getElementById('doble-face') as HTMLImageElement;
const src = await winnerEmbReady;
if (tok !== SIM.tok) { clearCand(); hideDoblePopup(); return null; }
im.decoding = 'async';
im.style.visibility = ''; im.dataset.n = lab(winner);
if (im.getAttribute('src') !== src) im.src = src;
tgt.textContent = '';
popup.classList.remove('tossing', 'res-cara', 'res-cruz', 'dc-enter');
coin.style.transition = 'none';
coin.className = 'coin';
popup.classList.remove('hidden');
if (!pack) {
  await frameAsync([...mine, ...border], 650);
  if (tok !== SIM.tok) { clearCand(); hideDoblePopup(); return null; }
}
const esCara = simRng() < 0.80;   // 80% de probabilidades de cara
dobleResultado = esCara ? 'cara' : 'cruz';
if (reduced) {
  coin.style.transition = 'none';
  coin.className = 'coin ' + (esCara ? 'coin-flip-cara' : 'coin-flip-cruz');
} else {
  popup.classList.add('dc-enter');
  // Espera al siguiente frame para confirmar el estado inicial sin reflujo forzado (offsetWidth).
  await new Promise<void>(r => requestAnimationFrame(() => requestAnimationFrame(() => r())));
  if (tok !== SIM.tok) { clearCand(); hideDoblePopup(); return null; }
  coin.style.transition = '';
  sfx.coin();
  popup.classList.add('tossing');
  coin.classList.add(esCara ? 'coin-flip-cara' : 'coin-flip-cruz');
}
// Sincronizado con la duración real de la moneda (1,4 s en public-ui.css).
await pause(1400, SIM.speed, reduced, 250);
if (tok !== SIM.tok) { clearCand(); hideDoblePopup(); return null; }
popup.classList.add(esCara ? 'res-cara' : 'res-cruz');
sfx.coinResult(esCara);
if (!esCara) {
  clearCand(); setBattleFocus(null);
  await pause(1350, SIM.speed, reduced, 600);
  if (tok !== SIM.tok) { hideDoblePopup(); return null; }
  hideDoblePopup();
  return "cruz";
}
await pause(300, SIM.speed, reduced, 0);
if (tok !== SIM.tok) { hideDoblePopup(); clearCand(); return null; }

// cara: mismo sorteo fluido que el inicial (requestAnimationFrame, desaceleración monotónica y sin reflujo)
const target = cands[Math.floor(simRng() * cands.length)];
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
tgt.innerHTML = `<div class="dc-fixed"><img class="dc-emb" src="${src}" alt="" width="28" height="28"><span class="dc-who-n">${escH(lab(winner))}</span><span class="dc-verb">conquereix també</span></div><div class="dc-slot" id="doble-slot"><b id="doble-slot-b"></b></div>`;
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
  if (pack) setBattleFocus({ atk: winner, munis: defMunis, spinMuni: finalMuni!, outline: true });
  else setBattleFocus({ atk: winner, def: target });
  sfx.slot('def', true, 1);
  slotB.textContent = lab(target);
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
          if (pack) setBattleFocus({ atk: winner, munis: defMunis, spinMuni: finalMuni!, outline: true });
          else setBattleFocus({ atk: winner, def: target });
        } else if (pack) {
          spinMuniFocus(e);
        } else {
          spinFocus('def', e);
        }
        sfx.slot('def', last, progress);
        slotAnim?.cancel();
        slotAnim = null;
        slotB.textContent = lab(last ? target : e);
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
if (tok !== SIM.tok) { clearCand(); hideDoblePopup(); return null; }
await pause(650, SIM.speed, reduced, 0);
clearCand();
if (tok !== SIM.tok) { hideDoblePopup(); return null; }
return target;   // el popup SIGUE visible
}

/** Oculta el popup de conquista doble. */
function hideDoblePopup() {
  document.getElementById('doble-popup')?.classList.add('hidden');
  document.body.classList.remove('doble-on');
  dobleResultado = null;
}

/** Conquesta doble completa: moneda → imperio → fusión del imperio entero. El popup se mantiene hasta acabar la fusión. */
async function runDoble(w: number, tok: number, pack = false): Promise<void> {
  const result = await showDoblePopup(w, pack);
  if (tok !== SIM.tok) { hideDoblePopup(); return; }
  if (result === "cruz") {
    msg(G.last, true);
    lastWasDouble = true;
    clearBattleFocus();
    frame([...G.S]);
    return;
  }
  if (result === null) return;
  const target = result;
  const Tg = G.E.get(target);
  if (!Tg) { hideDoblePopup(); return; }
  if (!pack) await frameAsync([...G.E.get(w)!.m, ...Tg.m], 650);
  if (tok !== SIM.tok) { hideDoblePopup(); return; }
  sfxX.doble();
  await runFusion(w, target).done;
  if (tok !== SIM.tok) { hideDoblePopup(); return; }
  pulseBorder(w);
  hideDoblePopup();
  msg(G.last,true);
  lastWasDouble=true;
  clearBattleFocus();
  if (G.E.size > 1) frame([...G.S]);
  scheduleSync(); refreshFront(); saveSimState();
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
 closeRank();hookPending=true;colIdx.clear();resetFusion();
 clearBattleFocus();
 const c=kind=="c"?"":$<HTMLSelectElement>("#sc").value;
 const si=$<HTMLInputElement>(kind=="c"?"#seedc":"#seed").value.trim();
 simSeed=si? (+si >>> 0) || hs(si) : Math.floor(Math.random()*1e9);
 simRng=rng(simSeed);
 simEp=DEV_TOOLS?$<HTMLInputElement>(kind=="c"?"#epc":"#ep").value.trim().slice(0,4):"";try{localStorage.setItem(kind=="c"?"cc_epc":"cc_ep",simEp)}catch(e){}
 const S=new Set<number>(c?byC[c]:M.map((_,i)=>i));
 SIM.tok++;stopCam();P.forEach(p=>{p.setAttribute("class","");p.style.cssText=""});
 G=newGame("s",{S});
 P.forEach((p,i)=>{if(!S.has(i)){p.style.fill="#17212f";p.style.stroke="#243049"}});
 S.forEach(i=>{G.ow[i]=i;G.E.set(i,{m:new Set([i]),pop:M[i][2]});paint(i)});
 rankPrev=new Map([...G.E.keys()].map(id=>[id,{pos:-1,size:1}]));
 refreshBorders();
 let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;S.forEach(i=>{x0=Math.min(x0,M[i][4]);x1=Math.max(x1,M[i][4]);y0=Math.min(y0,M[i][5]);y1=Math.max(y1,M[i][5])});
 x0-=120;y0-=120;const bw=x1-x0+120,bh=y1-y0+120,[a,b]=sz();vb.w=Math.max(bw,bh*a/b);vb.h=vb.w*b/a;vb.x=x0-(vb.w-bw)/2;vb.y=y0-(vb.h-bh)/2;setVB();
 hideMenu(true);renderCtl();setHud();msg(vsCards(null,null,[],[],undefined,true)+`<div class="vs-round">Llesta · <b>${G.E.size}</b> imperis · llavor ${simSeed}</div>`+nxt());

 scheduleSync();saveSimState();}
function saveLibreFromState(){const ok=writeSave(localStorage,LIBRE_KEY,makeSave({seed:simSeed,ep:simEp,c:scope(),round:G.round,S:[...G.S],ow:G.ow,E:[...G.E.entries()].map(([id,e])=>[id,{m:[...e.m],pop:e.pop}] as SavedEmpire),lives:G.lives,playerId:G.playerId},"libre"));if(!ok)console.warn("No s'ha pogut desar la partida lliure")}
function saveSimState(){if(G.mode==="l"){libreRuntime.patchState({lives:G.lives??0,over:G.libreOver??false},{save:true});return}const ok=writeSave(localStorage,SK(),makeSave({seed:simSeed,ep:simEp,c:scope(),round:G.round,S:[...G.S],ow:G.ow,E:[...G.E.entries()].map(([id,e])=>[id,{m:[...e.m],pop:e.pop}] as SavedEmpire)},"sim"));if(!ok)console.warn("No s'ha pogut desar la partida")}
function continueSim(kind:UMode="m"){libreDef=null;lastWasDouble=false;snapDraw=snapBat=null;leaderId=null;setRedo();closeRank();hookPending=false;colIdx.clear();rankPrev=null;const key=kind=="c"?"cc_simc_state":"cc_sim_state";const limit=kind=="c"?(COM?.M.length??buildCom().M.length):MM.length;const st=readSave(localStorage,key,limit,"sim");if(!st){toast("Partida guardada no vàlida; comença una partida nova");return}useUnits(kind);resetFusion();clearBattleFocus();simSeed=st.seed;simEp=String(st.ep||"");simRng=rng(simSeed);SIM.tok++;stopCam();P.forEach(p=>{p.setAttribute("class","");p.style.cssText=""});const r=restoreState(st);const S=r.S;G=newGame("s",{S,round:st.round});G.ow=r.ow;G.E=r.E;P.forEach((p,i)=>{if(!S.has(i)){p.style.fill="#17212f";p.style.stroke="#243049"}});G.E.forEach((e,id)=>e.m.forEach(i=>{G.ow[i]=id}));G.E.forEach((e,id)=>e.m.forEach(i=>paint(i)));fixColors();refreshBorders();scheduleSync();let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;S.forEach(i=>{x0=Math.min(x0,M[i][4]);x1=Math.max(x1,M[i][4]);y0=Math.min(y0,M[i][5]);y1=Math.max(y1,M[i][5])});x0-=120;y0-=120;const bw=x1-x0+120,bh=y1-y0+120,[a,b]=sz();vb.w=Math.max(bw,bh*a/b);vb.h=vb.w*b/a;vb.x=x0-(vb.w-bw)/2;vb.y=y0-(vb.h-bh)/2;setVB();hideMenu(true);if(G.E.size<=1)fin();else{renderCtl();setHud();msg(vsCards(null,null,[],[],undefined,true)+`<div class="vs-round">Simulació restaurada · <b>${G.E.size}</b> imperis · batalla ${G.round+1}</div>`+nxt())}}
function startLibre(muniId?:number){
  useUnits("m");snapDraw=snapBat=null;leaderId=null;setRedo();closeRank();hookPending=false;colIdx.clear();resetFusion();clearBattleFocus();libreDef=null;
  const si=Math.floor(Math.random()*1e9);simSeed=si;simRng=rng(simSeed);simEp="";SIM.tok++;stopCam();P.forEach(p=>{p.setAttribute("class","");p.style.cssText=""});
  const id=muniId!==undefined?muniId:Math.floor(Math.random()*M.length);
  libre.start(id);
  P.forEach((p,i)=>{const c=col(i);paint(i);});
  fixColors();refreshBorders();scheduleSync();
  let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;G.S.forEach(i=>{x0=Math.min(x0,M[i][4]);x1=Math.max(x1,M[i][4]);y0=Math.min(y0,M[i][5]);y1=Math.max(y1,M[i][5])});
  x0-=120;y0-=120;const bw=x1-x0+120,bh=y1-y0+120,[a,b]=sz();vb.w=Math.max(bw,bh*a/b);vb.h=vb.w*b/a;vb.x=x0-(vb.w-bw)/2;vb.y=y0-(vb.h-bh)/2;setVB();
  hideMenu(true);renderCtl();setHud();renderLibreTargets();reframeLibre(650);
  try{localStorage.removeItem(LIBRE_KEY)}catch(e){}
}
function continueLibre(){
  libreDef=null;snapDraw=snapBat=null;leaderId=null;setRedo();closeRank();hookPending=false;colIdx.clear();resetFusion();clearBattleFocus();
  const result=libre.continueResult();
  if(result.status==="missing"||result.status==="invalid"){toast("Partida lliure no vàlida; comença una partida nova");return}
  useUnits("m");
  simSeed=result.seed;simEp=result.ep;simRng=rng(simSeed);
  SIM.tok++;stopCam();P.forEach(p=>{p.setAttribute("class","");p.style.cssText=""});
  P.forEach((p,i)=>{if(!G.S.has(i)){p.style.fill="#17212f";p.style.stroke="#243049"}});
  G.E.forEach((e,id)=>e.m.forEach(i=>paint(i)));
  fixColors();refreshBorders();scheduleSync();
  let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9;G.S.forEach(i=>{x0=Math.min(x0,M[i][4]);x1=Math.max(x1,M[i][4]);y0=Math.min(y0,M[i][5]);y1=Math.max(y1,M[i][5])});
  x0-=120;y0-=120;const bw=x1-x0+120,bh=y1-y0+120,[a,b]=sz();vb.w=Math.max(bw,bh*a/b);vb.h=vb.w*b/a;vb.x=x0-(vb.w-bw)/2;vb.y=y0-(vb.h-bh)/2;setVB();
  hideMenu(true);renderCtl();setHud();renderLibreTargets();
  if(result.status==="victory"){showLibreVictory();return}
  if(result.status==="gameOver"){showLibreGameOver();return}
  reframeLibre(650);
}
function libreHud(){return "";}
function renderLibreTargets(){let confirmHtml="";if(libreDef!==null){confirmHtml=`<button class="g libre-confirm-btn" id="libre-confirm">Confirmar atac</button>`}msg(vsCards(G.playerId??-1,libreDef??null,[],[],undefined,true,libreDef!==null)+confirmHtml);if(G.mode==="l"&&G.playerId!=null)setBattleFocus({atk:G.playerId,def:null,cands:new Set(getAttackableNeighbors(G, i=>M[i][6], G.playerId)),outline:true});updateDefSel()}
function reframeLibre(ms=500){const ids=libreFollowIds(G, i=>M[i][6]);if(!ids.length)return;lastIds=ids;setBattleFocus({atk:G.playerId!,def:null,cands:new Set(getAttackableNeighbors(G, i=>M[i][6], G.playerId!)),outline:true});frame(ids,ms)}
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
function showLibreGameOver(){setNext(false);closeRank();frame([...G.S],1400);const m=G.playerId!==null?lab(G.playerId!):"";msg(libreHud()+`<div class="vs-end"><b>💀 Game Over</b><br>${m} ha estat conquerit.<br><button id="libre-again">🔄 Tornar a jugar</button><button class="g" id="libre-menu">🏠 Menú</button></div>`);hideSimNav();}
function showLibreVictory(){setNext(false);closeRank();frame([...G.S],1400);const m=G.playerId!==null?lab(G.playerId!):"";msg(libreHud()+`<div class="vs-end"><b>🏆 Victoria!</b><br>${m} ha conquerit tots els ${G.S.size} ${UL().pl}.<br><button id="libre-again">🔄 Tornar a jugar</button><button class="g" id="libre-menu">🏠 Menú</button></div>`);hideSimNav();confetti();}
function spin(c:number[],fin:number,cls:string,cb:()=>void){const kind:"atk"|"def"=cls==="rl"?"atk":"def";
 // Atacantes: c son CLAVES de imperio (se usan tal cual; G.ow[clave] puede apuntar a otro imperio si le quitaron el municipio fundador).
 // Defensores: c son municipios → imperio dueño. Se ilumina la frontera EXTERIOR de todo el imperio (renderHighlights).
 const emp=(i:number)=>kind==="atk"?i:G.ow[i];
 // Secuencia del sorteo (de imperios, no de municipios: dos fronteras del mismo imperio mostrarían el mismo nombre).
 // Se construye de atrás adelante desde el resultado final: dos slots consecutivos nunca son el mismo (a,b,a,c,a,c ✔ · a,b,c,c,c ✖).
  const fe=emp(fin),pool=[...new Set([...c.map(emp),fe])];
  const n=pool.length>1?(kind==="atk"?(pool.length>=6?15:12):11):1;
  const seq:number[]=new Array(n);
  seq[n-1]=fe;for(let k=n-2;k>=0;k--){const o=pool.filter(x=>x!==seq[k+1]);seq[k]=o[Math.floor(Math.random()*o.length)]}
  const stepDelay=(step:number)=>{
   const span=Math.max(1,n-2),t=Math.min(1,step/span);
   // Curva de desaceleración monotónica sin saltos bruscos al final.
   const eased=t*t*(0.55+0.45*t);
   return kind==="atk"?62+eased*310:68+eased*340;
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
function loop(fx?:{a:number,d:number}){
  if(libreGuard())return;
  setNext(false);closeRank();
 if(G.E.size<=1)return fin();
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
 if(hookPending){hookPending=false;showHook()}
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
          const {minIdx,newValue,improved}=applyReroll(rolls,simRng);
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
          resolveBattle(sa===sb?A.pop>=B.pop:sa>sb);
          return;
        }
        const diff=Math.abs(ta*am-tb*dm);
        if(diff===0){const vc=document.querySelector("#msg .vs");if(vc){vc.classList.remove("shake");void(vc as HTMLElement).offsetWidth;vc.classList.add("shake")}}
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
    const w=win?a:d,lo=win?d:a,W=G.E.get(w)!,Lo=G.E.get(lo)!;
    G.last=vsCards(a,d,ra,rb,win?"a":"d");lastWasDouble=false;msg(G.last);sfx.winner();contactBurst();
const massacre=isMassacre(ta*am,tb*dm);
      if(massacre){flashLine(contactD(a,d),"#e8323c",true);shake()}
    if(G.mode==="l"){libreDef=null;P.forEach(p=>p.classList.remove("def-sel"));highlightGroup.querySelectorAll('[data-def-sel="1"]').forEach(el=>el.remove())}
    const fu=(win||G.mode!=="l")?runFusion(w,lo):{done:Promise.resolve()};
    T(async()=>{const tok=SIM.tok;await fu.done;if(tok!==SIM.tok)return;if(G.mode==="l"){battleLibreResult(w,lo);return}clearBattleFocus();if(!dobleConquista){frame([...G.S]);}scheduleSync();refreshFront();saveSimState();let extra="";if(massacre){const t=weakestNeighbour(w);if(t!==null){await massacreFusion(w,t,tok);if(tok!==SIM.tok)return}}if(dobleConquista){dobleConquista=false;const defMunis=[...new Set(neighborMunis(w))];if(defMunis.length){const cam=frame(defMunis,650);const pres=runDoble(w,tok,true);await Promise.all([cam,pres]);if(tok!==SIM.tok)return}else{await runDoble(w,tok,false);if(tok!==SIM.tok)return}}afterBattle(extra)},reducedMotion()?0:delayMs(2000,SIM.speed));
  };
  step(0);
}

/* ---------- Massacre: destello rojo en la frontera + temblor de cámara ---------- */
const flashGroup=document.createElementNS("http://www.w3.org/2000/svg","g");flashGroup.setAttribute("pointer-events","none");svg.appendChild(flashGroup);
function contactD(a:number,d:number){return arcs.filter(x=>x.b!==null&&((owner(x.a)===a&&owner(x.b)===d)||(owner(x.a)===d&&owner(x.b)===a))).map(x=>x.d).join("")}
function flashLine(dd:string,color:string,big=false){
 if(reducedMotion())return;
 if(!dd)return;const p=document.createElementNS("http://www.w3.org/2000/svg","path");
 p.setAttribute("d",dd);p.setAttribute("class","flash"+(big?" big":""));p.style.fill="none";p.style.stroke=color;
 p.setAttribute("vector-effect","non-scaling-stroke");p.setAttribute("stroke-linecap","round");p.setAttribute("stroke-linejoin","round");
 flashGroup.appendChild(p);setTimeout(()=>p.remove(),1300)}
function shake(){if(reducedMotion())return;svg.classList.remove("shake");void svg.getBoundingClientRect();svg.classList.add("shake");setTimeout(()=>svg.classList.remove("shake"),600)}

/* ---------- Repetir sorteig / batalla (botones fuera del lienzo, no salen en la grabación) ---------- */
interface Snap{E:[number,{m:number[];pop:number}][];ow:Record<number,number>;round:number;last:string;doblePos:number;dobleConquista:boolean;rank:Map<number,{pos:number,size:number}>|null;col:[number,number][];a?:number;d?:number}
let snapDraw:Snap|null=null,snapBat:Snap|null=null,leaderId:number|null=null;
function takeSnap():Snap{return{E:[...G.E.entries()].map(([id,e])=>[id,{m:[...e.m],pop:e.pop}] as [number,{m:number[];pop:number}]),ow:{...G.ow},round:G.round,last:G.last,doblePos,dobleConquista,rank:rankPrev?new Map(rankPrev):null,col:[...colIdx.entries()]}}
function setRedo(){const d=document.getElementById("rd-draw") as HTMLButtonElement|null,b=document.getElementById("rd-bat") as HTMLButtonElement|null;if(d)d.disabled=!snapDraw;if(b)b.disabled=!snapBat}
/** Vuelve al estado guardado y corta cualquier animación en curso. El RNG NO se rebobina: al repetir sale un resultado distinto. */
function restoreSnap(sn:Snap){
 SIM.tok++;stopCam();fusion?.cancel();resetFusion();
 hideDoblePopup();clearCand();closeRank();hideMassacre();setNext(false);clearBattleFocus();flashGroup.innerHTML="";
 P.forEach(p=>p.classList.remove("pop","dim"));
 G.E=new Map(sn.E.map(([id,e])=>[id,{m:new Set(e.m),pop:e.pop}] as [number,Empire]));G.ow={...sn.ow};G.round=sn.round;G.last=sn.last;lastWasDouble=false;G.over=0;
 doblePos=sn.doblePos;dobleConquista=sn.dobleConquista;rankPrev=sn.rank?new Map(sn.rank):null;
 colIdx.clear();sn.col.forEach(([k,v])=>colIdx.set(k,v));
 G.E.forEach(e=>e.m.forEach(paint));refreshFront();
 leaderId=rankList()[0]?.id??null;
 msg("");renderCtl();setHud();frame([...G.S],400);scheduleSync();saveSimState();setRedo()}
function redoBattle(a:number,d:number){
 setBattleFocus({atk:a,def:d});frame([...G.E.get(a)!.m,...G.E.get(d)!.m]);battle(a,d)}
/** Cambio de líder (por nº de municipios): suena un aviso propio. */
function checkLeader(){const L=rankList()[0]?.id??null;if(leaderId!==null&&L!==null&&L!==leaderId)sfxX.leader();leaderId=L}

/* ---------- Confeti discreto (colores de la senyera) en el lienzo ---------- */
function confetti(){
 if(typeof matchMedia!=="undefined"&&matchMedia("(prefers-reduced-motion: reduce)").matches)return;
 const fr=$("#frame"),cv=document.createElement("canvas");cv.id="confetti";fr.appendChild(cv);
 const r=fr.getBoundingClientRect(),dpr=Math.min(2,window.devicePixelRatio||1);cv.width=Math.round(r.width*dpr);cv.height=Math.round(r.height*dpr);
 const g=cv.getContext("2d");if(!g){cv.remove();return}
 g.scale(dpr,dpr);
 const cols=["#fcc419","#da121a","#fcc419","#da121a","#ffffff"];
 const ps=Array.from({length:70},()=>({x:Math.random()*r.width,y:-20-Math.random()*r.height*.45,w:4+Math.random()*4,h:7+Math.random()*6,vy:90+Math.random()*90,vx:(Math.random()-.5)*40,rot:Math.random()*6.28,vr:(Math.random()-.5)*6,c:cols[Math.floor(Math.random()*cols.length)],ph:Math.random()*6.28}));
 const t0=performance.now();let last=t0;
 const tick=(t:number)=>{const dt=Math.min(.05,(t-last)/1000);last=t;const el=(t-t0)/1000;
  g.clearRect(0,0,r.width,r.height);
  const fade=el>3.2?Math.max(0,1-(el-3.2)/.8):1;
  for(const p of ps){p.y+=p.vy*dt;p.x+=p.vx*dt+Math.sin(el*2+p.ph)*.4;p.rot+=p.vr*dt;
   g.save();g.globalAlpha=fade*.9;g.translate(p.x,p.y);g.rotate(p.rot);g.scale(1,Math.abs(Math.cos(el*3+p.ph))*.8+.2);g.fillStyle=p.c;g.fillRect(-p.w/2,-p.h/2,p.w,p.h);g.restore()}
  if(el<4&&cv.isConnected)requestAnimationFrame(tick);else cv.remove()};
 requestAnimationFrame(tick)}

/* ---------- Clasificación: popup cada 3 batallas con el top 10 de imperios y la tabla actualizada ---------- */
type RankRow={id:number,pos:number,size:number};
let rankPrev:Map<number,{pos:number,size:number}>|null=null;   // foto de la clasificación anterior (pos -1 = sin posición conocida)
const rankList=():RankRow[]=>[...G.E.entries()].sort((x,y)=>y[1].m.size-x[1].m.size||y[1].pop-x[1].pop).map(([id,e],pos)=>({id,pos,size:e.m.size}));
function closeRank(){document.querySelectorAll("#rank:not(.leaving)").forEach(r=>{if(reducedMotion()){r.remove();return}r.classList.add("leaving");setTimeout(()=>r.remove(),delayMs(300,SIM.speed))});document.getElementById("confetti")?.remove();hideHook();hideMassacre()}
/* Hook d'inici: 2 s centrat al llenç mentre es fa el primer sorteig */
let hookPending=false,hookT=0;
function hideHook(){clearTimeout(hookT);document.getElementById("hook")?.remove()}
function showHook(){hideHook();
 const c=scope()||"Catalunya",w=document.createElement("div");w.id="hook";
 const card=document.createElement("div");card.className="hk-card";
 const t=document.createElement("div");t.className="hk-t";t.append("Qui dominarà");
 const b=document.createElement("b");b.textContent=c+"?";t.appendChild(b);
 const sb=document.createElement("div");sb.className="hk-s";sb.textContent=G.S.size+" "+UL().pl+" · 1 sol imperi";
 card.append(t,sb);w.appendChild(card);$("#frame").appendChild(w);hookT=window.setTimeout(hideHook,reducedMotion()?0:delayMs(2000,SIM.speed))}
 function afterBattle(extra:string){if(G.mode==="l")return;checkLeader();
  if(G.E.size<=1){fin();return}
  if(G.round%3===0){msg("");showRank();setNext(true);return}
  nxt();
  if(extra){const pn=$("#pn");pn.insertAdjacentHTML("beforeend",extra)}}
function showRank(){
 closeRank();sfx.rank();
 const ROW=34,all=rankList(),top=all.slice(0,10),prev=rankPrev;
 const esc=(t:string)=>t.replace(/&/g,"&amp;").replace(/</g,"&lt;");
 const pl=prev?[...prev.entries()].find(([,v])=>v.pos===0):undefined,newLead=!!pl&&top.length>0&&pl[0]!==top[0].id;
 const rows=top.map((r,i)=>{
  const p=prev?.get(r.id),known=!!p&&p.pos>=0,y0=known?Math.min(p!.pos,10)*ROW:r.pos*ROW,hide=!known||p!.pos>=10;
  const dPos=known?p!.pos-r.pos:0,from=p?p.size:r.size;
  return `<div class="rk-row${r.pos<3?" top"+(r.pos+1):""}${dPos>0?" mv-up":dPos<0?" mv-dn":""}${r.pos===0&&newLead?" newlead":""}" style="transform:translateY(${y0}px);opacity:${hide?0:1};--d:${250+i*25}ms" data-y="${r.pos*ROW}" data-from="${from}" data-to="${r.size}">`+
   `<span class="rk-pos">${r.pos+1}</span><img class="rk-emb" src="${emblemUrl(r.id)}" alt="" data-n="${qa(lab(r.id))}" onerror="window.__embFb(this)">`+
   `<span class="rk-name">${esc(lab(r.id))}</span><span class="rk-n">${from}</span>`+
   `<span class="rk-d">${dPos>0?`<i class="up">↑${dPos}</i>`:dPos<0?`<i class="dn">↓${-dPos}</i>`:""}</span></div>`}).join("");
 const el=document.createElement("div");el.id="rank";
 el.innerHTML=`<div class="rk-card"><div class="rk-h"><b>🏆 Classificació</b><small>${newLead?"👑 Nou líder · ":""}Després de la batalla ${G.round} · ${G.E.size} imperis</small></div><div class="rk-list" style="height:${top.length*ROW-4}px">${rows}</div></div>`;
 $("#frame").appendChild(el);
// la tabla se «actualiza» tras un instante: las filas se deslizan a su nueva posición y los contadores suben
  const tok=SIM.tok,reduced=reducedMotion();
  const apply=()=>{
   if(tok!==SIM.tok||!el.isConnected)return;
   el.querySelectorAll<HTMLElement>(".rk-row").forEach((row,i)=>{
    row.style.transitionDelay=reduced?"0ms":`${i*25}ms`;row.style.transform=`translateY(${row.dataset.y}px)`;row.style.opacity="1";
    const n=row.querySelector<HTMLElement>(".rk-n")!,a=+row.dataset.from!,b=+row.dataset.to!;
    if(a===b||reduced){n.textContent=String(b);return}
    setTimeout(()=>{
     if(tok!==SIM.tok||!el.isConnected)return;
     const t0=performance.now(),tick=(t:number)=>{const k=Math.min(1,(t-t0)/delayMs(800,SIM.speed));n.textContent=String(Math.round(a+(b-a)*k));if(k<1&&el.isConnected&&tok===SIM.tok)requestAnimationFrame(tick)};requestAnimationFrame(tick)
    },delayMs(i*25,SIM.speed))
   })
  };
  setTimeout(apply,reduced?0:delayMs(250,SIM.speed));
  rankPrev=new Map(all.map(r=>[r.id,{pos:r.pos,size:r.size}]))}
function fin(){if(libreGuard())return;sfx.final();closeRank();G.over=1;clearBattleFocus();frame([...G.S],1400);confetti();hideSimNav();setNext(false);const t=[...G.E.entries()].sort((x,y)=>y[1].m.size-x[1].m.size)[0],c=scope()||"Catalunya";
 G.txt=`Conquesta Catalunya 🎰 Simulació${UM=="c"?" de comarques":""} (${c})\n🏆 ${M[t[0]][0]} domina ${t[1].m.size} de ${G.S.size} ${UL().pl} en ${G.round} batalles`;
 try{localStorage.removeItem(SK());localStorage.setItem(UM=="c"?"cc_simc":"cc_sim",JSON.stringify({seed:simSeed,c,winner:M[t[0]][0],size:t[1].m.size,total:G.S.size,rounds:G.round}))}catch(e){}
 msg((G.last||"")+`<div class="vs-end"><b>🏆 ${G.E.size>1?"Major imperi:":"Conquesta "+c+"!"} ${M[t[0]][0]}</b><br>${G.txt.split("\n")[1]}<br><button id="sh">📤 Comparteix</button><button id="again">🔄 Una altra vegada</button><button class="g" id="mn">🏠 Menú</button></div>`,lastWasDouble)}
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

if (typeof ResizeObserver !== "undefined") {
  const pnEl = $("#pn"), frameEl = $("#frame");
  let lastPnH = -1, lastRefitH = 0, raf = 0;
  new ResizeObserver(() => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      const h = pnEl.offsetHeight;                 // alto de layout, sin transforms
      if (h !== lastPnH) {                          // --pn-h solo si cambia de verdad
        lastPnH = h;
        frameEl.style.setProperty("--pn-h", h + "px");
      }
      if (!booted || h === 0) return;               // #pn vacío (display:none) NO es un cambio de layout
      if (Math.abs(h - lastRefitH) < 4) return;     // al volver al mismo alto, no se reencuadra
      lastRefitH = h;
      refit();
    });
  }).observe(pnEl);
}