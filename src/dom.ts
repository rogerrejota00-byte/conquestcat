export const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector(s) as T;
export const hs=(s:string)=>{let h=2166136261;for(const c of s){h^=c.charCodeAt(0);h=Math.imul(h,16777619)}return h>>>0};
export const rng=(a:number)=>()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
export const fmt=(n:number)=>n.toLocaleString("ca-ES");
/** Actualiza el panel en sitio: reutiliza los nodos existentes (misma identidad y listeners) y solo sustituye los que cambian de etiqueta o desaparecen. */
export const morph=(dst:Element,src:Element)=>{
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
export const nm=(t:string)=>t.length>20?t.slice(0,19)+"…":t;   // máx. 20 caracteres (espacios y «…» incluidos)
export const nameFs=(t:string)=>t.length>30?".84em":t.length>22?".92em":"";
export const escH = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
export const qa=(t:string)=>t.replace(/&/g,"&amp;").replace(/"/g,"&quot;").replace(/</g,"&lt;");
export const reducedMotion=()=>typeof matchMedia!=="undefined"&&matchMedia("(prefers-reduced-motion: reduce)").matches;
