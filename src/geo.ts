import type { Muni } from "./types";

export interface Arc { a:number; b:number|null; d:string }
export function computeArcs(M:Muni[]):Arc[]{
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
const arcs:Arc[]=[];arcMap.forEach(items=>{
 if(items.length===1)arcs.push(items[0]);
 else if(items.length===2){items[0].b=items[1].a;arcs.push(items[0])}
});
return arcs}
/** Construeix (una sola vegada) el «mapa» de comarques amb el mateix format de tupla que els municipis:
    població = suma, veïns = comarques amb algun municipi veí, traçat = unió dels traçats, fronteres = arcs entre comarques diferents. */
export function makeComarques(MM:Muni[],byC:Record<string,number[]>,arcsM:Arc[]){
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
 return {M:CM,arcs:carcs,geo:false}}
/** Centre i radi del cercle inscrit de cada comarca (per al lloc de l'escut): graella + distància a la frontera exterior. Cal que els traçats siguin al DOM. */
export function calcInscribed(C:{M:Muni[];arcs:Arc[]},svg:SVGSVGElement,P:SVGPathElement[]){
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
