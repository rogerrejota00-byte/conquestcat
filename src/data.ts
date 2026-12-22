import type { Data } from "./types";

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
export async function loadData():Promise<Data>{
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
