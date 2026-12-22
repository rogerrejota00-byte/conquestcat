// Pantallas para grabar historias (solo desarrollo): municipios caídos y municipios vivos.
import { $, escH } from "./dom";
import { readSave } from "./save";
import type { Muni } from "./types";

function show(M:Muni[],alive:boolean,toast:(t:string)=>void){
 const st=readSave(localStorage,"cc_sim_state",M.length,"sim");
 if(!st){toast("No hi ha cap simulació de municipis desada");return}
 const size=new Map<number,number>(st.E.map((x:[number,{m:number[]}])=>[x[0],x[1].m.length]));
 const ids:number[]=[...st.S].filter((i:number)=>size.has(i)===alive).sort((a:number,b:number)=>M[a][0].localeCompare(M[b][0],"ca"));
 const cols=ids.length>120?3:ids.length>40?2:1;
 const note=(i:number)=>cols===3?"":alive?`<small>${size.get(i)} municipis</small>`:`<small>${escH(M[st.ow[i]][0])}</small>`;
 const el=document.createElement("div");el.id="credits";
 el.innerHTML=`<h2>${alive?"Encara vius":"Municipis caiguts"}<span>${ids.length}</span></h2><div class="cr-view"><ul style="columns:${cols}">${ids.map(i=>`<li>${escH(M[i][0])}${note(i)}</li>`).join("")}</ul></div>`;
 const menu=$("#menu");menu.style.display="none";$("#frame").appendChild(el);
 const view=el.querySelector<HTMLElement>(".cr-view")!,list=view.firstElementChild as HTMLElement;
 // entre 8 y 55 s, para que quepa en una historia; tocar la pantalla cierra
 const anim=list.animate([{transform:`translateY(${view.clientHeight}px)`},{transform:`translateY(-${list.offsetHeight}px)`}],
  {duration:Math.min(55,Math.max(8,ids.length*.12))*1000,delay:1000,fill:"both",easing:"linear"});
 el.onclick=()=>{anim.cancel();el.remove();menu.style.display=""};
}

export function initCredits(M:Muni[],toast:(t:string)=>void){
 $("#cr-dead").onclick=()=>show(M,false,toast);
 $("#cr-alive").onclick=()=>show(M,true,toast);
}
