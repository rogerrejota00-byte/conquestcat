// Cámara del mapa: encuadre, animación, arrastre, pinza y rueda.
import { sfx } from "./sound";
import { cameraDelay } from "./timing";
import { reducedMotion } from "./dom";
import { SIM } from "./store";
import { TT } from "./tiktok";

export interface CameraEnv{svg:SVGSVGElement;w:number;h:number;paths:()=>SVGPathElement[];prepare:(view:{x:number;y:number;w:number;h:number},scale:number)=>void;moved:()=>void;settled:()=>void;onTap:(target:EventTarget|null)=>void}
let env:CameraEnv,svg:SVGSVGElement;
export let vb={x:0,y:0,w:0,h:0};
// Mientras dura un gesto (arrastre, pinza, rueda) el tamaño/rect del SVG se lee una sola vez: leer clientWidth o
// getBoundingClientRect justo después de cambiar el viewBox obliga al navegador a recalcular el layout en CADA evento.
let gz:number[]|null=null,gr:DOMRect|null=null;
export const sz=()=>gz??[svg.clientWidth,svg.clientHeight];
export const sc=()=>{const[a,b]=sz();return Math.min(a/vb.w,b/vb.h)};
export function setVB(){svg.setAttribute("viewBox",`${vb.x} ${vb.y} ${vb.w} ${vb.h}`);env.moved()}
export function toW(sx:number,sy:number){const[a,b]=sz(),s=sc();return[vb.x+(sx-(a-vb.w*s)/2)/s,vb.y+(sy-(b-vb.h*s)/2)/s]}
/** Calcula el nuevo encuadre (sin tocar el DOM). Limita el zoom a [120, env.w*1.6] en vez de rechazarlo. Devuelve false si no cambia nada. */
function zoomState(f:number,sx:number,sy:number):boolean{const[wx,wy]=toW(sx,sy);const nw=Math.min(env.w*1.6,Math.max(120,vb.w/f));if(Math.abs(nw-vb.w)<1e-6)return false;const r=vb.h/vb.w;vb.w=nw;vb.h=nw*r;const[a,b]=sz(),s=sc();vb.x=wx-(sx-(a-vb.w*s)/2)/s;vb.y=wy-(sy-(b-vb.h*s)/2)/s;return true}
/** Todo el mapa, centrado y con margen, sea cual sea la proporción del contenedor. */
let ext:{x:number;y:number;w:number;h:number}|null=null;
function extent(){if(!ext){let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;for(let i=0;i<env.paths().length;i++){const r=bb(i);x0=Math.min(x0,r.x);y0=Math.min(y0,r.y);x1=Math.max(x1,r.x+r.width);y1=Math.max(y1,r.y+r.height)}ext={x:x0,y:y0,w:x1-x0,h:y1-y0}}return ext}
/** Zona de encuadre: la mitad superior, bajo el margen de arriba. */
export function zone(){const b=sz()[1],top=TT.on?b*TT.top/100:40,bot=b*(TT.on?TT.split:TT.splitPub)/100,h=Math.max(60,bot-top);return{top,bot,h,cy:(top+bot)/2}}
/** Mapa entero, de lado a lado del lienzo (2 % de aire), centrado en el hueco libre. */
const FULL_K=.911;   // factor de aire del mapa entero (menor = más grande)
/** Encuadre del mapa entero: el mismo en reposo y en cualquier zoom out de la simulación. */
export function fullView(){const[a,b]=sz(),e=extent(),z=zone();
  const sw=TT.on?Math.max(.4,1-(TT.left+TT.right)/100):1;
  const w=Math.max(e.w/sw,e.h*a/Math.max(120,z.h-12))*FULL_K,s=a/w;
  return{x:e.x+e.w/2-w/2,y:e.y+e.h/2-z.cy/s,w,h:w*b/a}}
export function fitAll(){const[a,b]=sz();if(!a||!b)return;Object.assign(vb,fullView());setVB()}
/** Si cambia el tamaño del mapa (giro, teclado, panel…) se conserva el centro y el ancho de vista. */
export let lastIds:number[]=[];   // último encuadre pedido (combate o mapa entero): refit() lo reutiliza en vez de volver al mapa completo
export let idleView=true;

const bbc:(DOMRect|undefined)[]=[];
export const bb=(i:number)=>(bbc[i]??=env.paths()[i].getBBox());
let camRaf=0;
let frameCancel:(()=>void)|null=null;
export function stopCam(){cancelAnimationFrame(camRaf);camRaf=0;frameCancel?.();frameCancel=null}
/** Espera a que la cámara esté quieta, aunque un reencuadre (refit) haya sustituido la animación original. */
export const camIdle=()=>new Promise<void>(r=>{const w=()=>{if(camRaf)requestAnimationFrame(w);else r()};w()});
export function frame(ids:number[],ms=850):Promise<void>{
  lastIds=ids;
  let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;
  for(const i of ids){const r=bb(i);x0=Math.min(x0,r.x);y0=Math.min(y0,r.y);x1=Math.max(x1,r.x+r.width);y1=Math.max(y1,r.y+r.height)}
  const px=(x1-x0)*.1+15,py=(y1-y0)*.1+15;x0-=px;x1+=px;y0-=py;y1+=py;
  const[a,b]=sz(),z=zone(),be=Math.max(60,z.h-12),w=Math.max(x1-x0,(y1-y0)*a/be,150),h=w*b/a,s=a/w,f={...vb},t=ids.length===env.paths().length?fullView():{x:(x0+x1)/2-w/2,y:(y0+y1)/2-z.cy/s,w,h},d=cameraDelay(ms,SIM.speed,reducedMotion());
  let resolveDone:()=>void=()=>{};
  const done=new Promise<void>(r=>resolveDone=r);
  stopCam();
  frameCancel=()=>{resolveDone();frameCancel=null};
  if(t.w<f.w*0.88)sfx.zoomIn();
   env.prepare(t,Math.min(a/t.w,b/t.h));
  const fcx=f.x+f.w/2,fcy=f.y+f.h/2,tcx=t.x+t.w/2,tcy=t.y+t.h/2;
  let t0=0;   // el reloj arranca en el primer fotograma: el trabajo previo (escudos, pintado, guardado) no se "come" la animación
  const run=(n:number)=>{t0||=n;const k=d<=0?1:Math.min(1,(n-t0)/d),e=k<.5?4*k*k*k:1-Math.pow(-2*k+2,3)/2;
   const cw=f.w*Math.pow(t.w/f.w,e),ch=cw*b/a,cx=fcx+(tcx-fcx)*e,cy=fcy+(tcy-fcy)*e;
   vb.w=cw;vb.h=ch;vb.x=cx-cw/2;vb.y=cy-ch/2;setVB();if(k<1)camRaf=requestAnimationFrame(run);else{camRaf=0;env.settled();resolveDone();frameCancel=null}};
  camRaf=requestAnimationFrame(run);
  return done}
const ptr=new Map<number,[number,number]>();let moved=0,pd=0,pcx=0,pcy=0;
const gBegin=()=>{if(!gz){gz=[svg.clientWidth,svg.clientHeight];gr=svg.getBoundingClientRect()}};
const gEnd=()=>{if(ptr.size===0&&!wheelRaf){gz=null;gr=null;env.settled()}};
/** Como mucho UN cambio de viewBox por frame, aunque lleguen varios pointermove. */
let vbQ=0;const queueVB=()=>{if(!vbQ)vbQ=requestAnimationFrame(()=>{vbQ=0;setVB()})};
const dist=()=>{const[p,q]=[...ptr.values()];return Math.hypot(p[0]-q[0],p[1]-q[1])};
const ctr=():[number,number]=>{const[p,q]=[...ptr.values()],r=gr??svg.getBoundingClientRect();return[(p[0]+q[0])/2-r.left,(p[1]+q[1])/2-r.top]};
/* pinza: una vez por frame, con los DOS dedos ya actualizados. Zoom alrededor del centro anterior + desplazamiento del centro. */
let pinchQ=0;
const pinchStep=()=>{pinchQ=0;if(ptr.size!==2)return;const d=dist(),[cx,cy]=ctr();
  if(pd){zoomState(d/pd,pcx,pcy);const s=sc();vb.x-=(cx-pcx)/s;vb.y-=(cy-pcy)/s;setVB()}
  pd=d;pcx=cx;pcy=cy};
const up=(e:PointerEvent)=>{const tap=moved===0;ptr.delete(e.pointerId);pd=0;gEnd();if(tap)env.onTap(e.target)};
/* Rueda / trackpad: el zoom es proporcional al desplazamiento (exponencial) y se aplica suavizado frame a frame hacia el objetivo,
   en lugar de saltar ×1,25 de golpe por cada evento. */
let zRem=1,zAx=0,zAy=0,wheelRaf=0,zLast=0;
const wheelStep=(now:number)=>{
 const dt=Math.min(50,Math.max(1,now-zLast));zLast=now;
 const f=Math.pow(zRem,1-Math.exp(-dt/80));   // ~80 ms de suavizado
 if(zoomState(f,zAx,zAy))zRem/=f;else zRem=1;
 setVB();
 if(Math.abs(Math.log(zRem))>.002)wheelRaf=requestAnimationFrame(wheelStep);else{wheelRaf=0;zRem=1;gEnd()}};

export const camBusy=()=>!!camRaf||!!wheelRaf||!!gz;
export const setIdle=(v:boolean)=>{idleView=v};
export const setLastIds=(v:number[])=>{lastIds=v};
export const resetBounds=()=>{bbc.length=0;ext=null};
export function initCamera(e:CameraEnv){
env=e;svg=e.svg;vb={x:0,y:0,w:e.w,h:e.h};
if(typeof ResizeObserver!=="undefined")new ResizeObserver(()=>{const[a,b]=sz();if(!a||!b)return;
  if(idleView){fitAll();return}
  if(!document.body.classList.contains("tiktok")&&lastIds.length){frame(lastIds,120);return}   // público: el área del mapa cambia con las tarjetas/dock → se reencuadra con el tamaño nuevo
  const cx=vb.x+vb.w/2,cy=vb.y+vb.h/2;vb.h=vb.w*b/a;vb.x=cx-vb.w/2;vb.y=cy-vb.h/2;setVB()}).observe(svg);
svg.addEventListener("pointerdown",e=>{stopCam();gBegin();ptr.set(e.pointerId,[e.clientX,e.clientY]);moved=0;if(ptr.size==2){pd=dist();[pcx,pcy]=ctr()}});
svg.addEventListener("pointermove",e=>{if(!ptr.has(e.pointerId))return;const o=ptr.get(e.pointerId)!;
 if(ptr.size==1){const dx=e.clientX-o[0],dy=e.clientY-o[1];moved+=Math.abs(dx)+Math.abs(dy);const s=sc();vb.x-=dx/s;vb.y-=dy/s;queueVB()}
 ptr.set(e.pointerId,[e.clientX,e.clientY]);
 if(ptr.size==2){moved=99;pinchQ||=requestAnimationFrame(pinchStep)}});
svg.addEventListener("pointerup",up);svg.addEventListener("pointercancel",e=>{ptr.delete(e.pointerId);pd=0;gEnd()});
svg.addEventListener("wheel",e=>{e.preventDefault();stopCam();gBegin();
 const dy=Math.max(-300,Math.min(300,e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?100:1)));
 zRem=Math.max(.05,Math.min(20,zRem*Math.exp(-dy*(e.ctrlKey?.012:.0022))));
 zAx=e.clientX-gr!.left;zAy=e.clientY-gr!.top;
 if(!wheelRaf){zLast=performance.now()-16;wheelRaf=requestAnimationFrame(wheelStep)}},{passive:false});
}