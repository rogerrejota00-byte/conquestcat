import { $ } from "./dom";

/* ---------- Confeti discreto (colores de la senyera) en el lienzo ---------- */
export function confetti(){
 if(typeof matchMedia!=="undefined"&&matchMedia("(prefers-reduced-motion: reduce)").matches)return;
 const fr=$("#frame");fr.querySelector("#confetti")?.remove();
 const cv=document.createElement("canvas");cv.id="confetti";fr.appendChild(cv);
 const r=fr.getBoundingClientRect(),dpr=Math.min(2,window.devicePixelRatio||1);cv.width=Math.round(r.width*dpr);cv.height=Math.round(r.height*dpr);
 const g=cv.getContext("2d");if(!g){cv.remove();return}
 g.scale(dpr,dpr);
 const cols=["#fcc419","#fcc419","#da121a","#fff3bf"];
 const w=r.width,h=r.height;
 /* Una sola lluvia escalonada: pocas piezas, caída lenta y vaivén suave */
 const n=Math.round(Math.min(90,Math.max(45,w/6)));
 const ps=Array.from({length:n},(_,i)=>({x:(i+Math.random())*w/n,y:-12-Math.random()*h*.5,
  s:5+Math.random()*3,v:h*(.22+Math.random()*.1),ph:Math.random()*6.28,c:cols[i%cols.length]}));
 const t0=performance.now(),END=4.5;
 const tick=(t:number)=>{const el=(t-t0)/1000;
  g.clearRect(0,0,w,h);
  g.globalAlpha=.9*Math.max(0,Math.min(1,END-el));
  for(const p of ps){const flip=Math.cos(el*2.4+p.ph);
   g.save();g.translate(p.x+Math.sin(el*1.6+p.ph)*10,p.y+p.v*el);g.rotate(Math.sin(el+p.ph)*.6);
   g.fillStyle=p.c;g.fillRect(-p.s/2,-p.s*.8*flip,p.s,p.s*1.6*flip);g.restore()}
  if(el<END&&cv.isConnected)requestAnimationFrame(tick);else cv.remove()};
 requestAnimationFrame(tick)}