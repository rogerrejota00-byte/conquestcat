const BASE = new URL(import.meta.env.BASE_URL, document.baseURI).href;

export const asset=(p:string)=>new URL(p.replace(/^\/+/,""),BASE).href;