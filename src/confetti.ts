import { $ } from "./dom";

/* ---------- Confeti discreto (colores de la senyera) en el lienzo ---------- */
export function confetti(){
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

