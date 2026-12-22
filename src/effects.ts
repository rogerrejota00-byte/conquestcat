import { reducedMotion } from "./dom";

let svg:SVGSVGElement,flashGroup:SVGGElement;
export function initEffects(el:SVGSVGElement){svg=el;
flashGroup=document.createElementNS("http://www.w3.org/2000/svg","g");flashGroup.setAttribute("pointer-events","none");svg.appendChild(flashGroup);
}
export const clearFlashes=()=>{flashGroup.innerHTML=""};
export function flashLine(dd:string,color:string,big=false){
 if(reducedMotion())return;
 if(!dd)return;const p=document.createElementNS("http://www.w3.org/2000/svg","path");
 p.setAttribute("d",dd);p.setAttribute("class","flash"+(big?" big":""));p.style.fill="none";p.style.stroke=color;
 p.setAttribute("vector-effect","non-scaling-stroke");p.setAttribute("stroke-linecap","round");p.setAttribute("stroke-linejoin","round");
 flashGroup.appendChild(p);setTimeout(()=>p.remove(),1300)}
export function shake(){if(reducedMotion())return;svg.classList.remove("shake");void svg.getBoundingClientRect();svg.classList.add("shake");setTimeout(()=>svg.classList.remove("shake"),600)}
