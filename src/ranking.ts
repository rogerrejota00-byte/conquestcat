import { $, qa, reducedMotion } from "./dom";
import { G, SIM } from "./store";
import { sfx } from "./sound";
import { delayMs } from "./timing";

/* ---------- Clasificación: popup cada 3 batallas con el top 10 de imperios y la tabla actualizada ---------- */
export type RankRow={id:number,pos:number,size:number};
export let rankPrev:Map<number,{pos:number,size:number}>|null=null;   // foto de la clasificación anterior (pos -1 = sin posición conocida)
export const rankList=():RankRow[]=>[...G.E.entries()].sort((x,y)=>y[1].m.size-x[1].m.size||y[1].pop-x[1].pop).map(([id,e],pos)=>({id,pos,size:e.m.size}));
export function closeRank(){document.querySelectorAll("#rank:not(.leaving)").forEach(r=>{if(reducedMotion()){r.remove();return}r.classList.add("leaving");setTimeout(()=>r.remove(),delayMs(300,SIM.speed))});document.getElementById("confetti")?.remove();hideHook()}
/* Hook d'inici: 2 s centrat al llenç mentre es fa el primer sorteig */
export let hookPending=false,hookT=0;
export function hideHook(){clearTimeout(hookT);document.getElementById("hook")?.remove()}
export function showHook(scopeName:string,units:string){hideHook();
 const c=scopeName,w=document.createElement("div");w.id="hook";
 const card=document.createElement("div");card.className="hk-card";
 const t=document.createElement("div");t.className="hk-t";t.append("Qui dominarà");
 const b=document.createElement("b");b.textContent=c+"?";t.appendChild(b);
 const sb=document.createElement("div");sb.className="hk-s";sb.textContent=G.S.size+" "+units+" · 1 sol imperi";
 card.append(t,sb);w.appendChild(card);$("#frame").appendChild(w);hookT=window.setTimeout(hideHook,reducedMotion()?0:delayMs(2000,SIM.speed))}
export function showRank(emblemUrl:(id:number)=>string,lab:(id:number)=>string){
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
export const setRankPrev=(v:typeof rankPrev)=>{rankPrev=v};
export const setHookPending=(v:boolean)=>{hookPending=v};
