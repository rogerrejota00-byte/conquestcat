// Reglas puras (sin DOM): se pueden probar.
/** Massacre: victoria por más del doble. */
export const isMassacre=(a:number,b:number)=>Math.round(Math.max(a,b)*10)>2*Math.round(Math.min(a,b)*10);
/** Imperio más débil: menos municipios y, a igualdad, menos población. */
export function weakest(ids:Iterable<number>,E:Map<number,{m:Set<number>;pop:number}>):number|null{
 let best:number|null=null;
 for(const n of ids){const e=E.get(n);if(!e)continue;const b=best===null?null:E.get(best)!;
  if(!b||e.m.size<b.m.size||(e.m.size===b.m.size&&e.pop<b.pop))best=n}
 return best}

/** Resultado de la conquista doble: moneda (p de cara) y, si sale cara, imperio elegido. */
export function planDouble(cands:number[],rng:()=>number,p=0.5):{heads:boolean;target:number|null}{
  const heads=rng()<p;
  return{heads,target:heads?cands[Math.floor(rng()*cands.length)]:null}}
/** El ganador se queda con el imperio perdedor entero. */
export function transfer(E:Map<number,{m:Set<number>;pop:number}>,ow:Record<number,number>,w:number,lo:number){
 const W=E.get(w)!,L=E.get(lo)!,kept=[...W.m],gained=[...L.m];
 gained.forEach(i=>{ow[i]=w;W.m.add(i)});W.pop+=L.pop;E.delete(lo);
 return{kept,gained}}