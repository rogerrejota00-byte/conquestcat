// Solo desarrollo: avisa en consola de los tirones (fotogramas de más de 50 ms).
import { G } from "./store";
export function watchFrames(){let last=performance.now();
 const tick=(t:number)=>{if(t-last>50&&!document.hidden)console.warn(`[fluidez] ${Math.round(t-last)} ms · ${G?.E.size??0} imperios`);last=t;requestAnimationFrame(tick)};
 requestAnimationFrame(tick)}
